import 'server-only';

import { generateReferenceCode, parsePaymentMethods, todayIsoDate, type PaymentMethod } from '@/lib/campaigns';
import { query, type TxClient } from '@/lib/db';
import { cleanImageUrls, parseImageUrls } from '@/lib/imageUrls';
import { onlineDeadlinePassed } from '@/lib/conclaveTarget';
export { onlineDeadlinePassed, onlineRate, registerTarget, type RegisterTarget } from '@/lib/conclaveTarget';
import { parseAmount, parseDateOnly, sanitizeSlug, sanitizeText, sanitizeTitle } from '@/lib/fundsValidation';

export const CONCLAVE_LEVELS = ['national', 'luzon_jurisdictional', 'region_ii'] as const;
export type ConclaveLevel = (typeof CONCLAVE_LEVELS)[number];
export const LEVEL_LABEL: Record<ConclaveLevel, string> = {
  national: 'National Conclave',
  luzon_jurisdictional: 'Luzon Jurisdictional Conclave',
  region_ii: 'Region II Conclave',
};

export const REGISTRATION_KINDS = ['early_bird', 'walk_in'] as const;
export type RegistrationKind = (typeof REGISTRATION_KINDS)[number];
export const REGISTRATION_STATUSES = ['pending', 'paid', 'cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];
export const DELEGATE_ROLES = ['delegate', 'advisor', 'observer', 'other'] as const;
export type DelegateRole = (typeof DELEGATE_ROLES)[number];

const MAX_DELEGATES = 60;
const MAX_IMAGES = 6;

export type Conclave = {
  id: number;
  name: string;
  slug: string;
  level: ConclaveLevel;
  venue: string | null;
  start_date: string;
  end_date: string;
  early_bird_fee: number;
  early_bird_until: string | null;
  walk_in_fee: number;
  registration_open: boolean;
  payment_methods: PaymentMethod[];
  notes: string | null;
  event_id: number | null;
  image_urls: string[];
};

export type ConclaveSummary = Conclave & {
  chapters: number;
  delegates: number;
  pending: number;
  expected: number;
  collected: number;
};

export type Delegate = {
  id: number;
  full_name: string;
  role: DelegateRole;
  role_other: string | null;
  email: string | null;
  fee: number;
  checked_in_at: string | null;
};

export type Registration = {
  id: number;
  conclave_id: number;
  reference_code: string;
  chapter_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  kind: RegistrationKind;
  status: RegistrationStatus;
  total_amount: number;
  payment_ref: string | null;
  payment_submitted_at: string | null;
  paid_at: string | null;
  admin_note: string | null;
  created_at: string;
  payment_proof_path: string | null;
  delegates: Delegate[];
};

const CONCLAVE_COLUMNS = `c.id, c.name, c.slug, c.level, c.venue, c.start_date, c.end_date, c.early_bird_fee, c.early_bird_until,
  c.walk_in_fee, c.registration_open, c.payment_methods, c.notes, c.event_id, c.image_urls`;

function toConclave(row: Record<string, unknown>): Conclave {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    level: (CONCLAVE_LEVELS as readonly string[]).includes(String(row.level)) ? (row.level as ConclaveLevel) : 'region_ii',
    venue: (row.venue as string | null) ?? null,
    start_date: String(row.start_date),
    end_date: String(row.end_date),
    early_bird_fee: Number(row.early_bird_fee ?? 0),
    early_bird_until: (row.early_bird_until as string | null) ?? null,
    walk_in_fee: Number(row.walk_in_fee ?? 0),
    registration_open: !!row.registration_open,
    payment_methods: parsePaymentMethods(row.payment_methods),
    notes: (row.notes as string | null) ?? null,
    event_id: row.event_id ? Number(row.event_id) : null,
    image_urls: parseImageUrls(row.image_urls, MAX_IMAGES),
  };
}

export async function loadConclaves(): Promise<ConclaveSummary[]> {
  const rows = await query(
    `SELECT ${CONCLAVE_COLUMNS},
            (SELECT COUNT(*) FROM conclave_registrations r WHERE r.conclave_id = c.id AND r.status <> 'cancelled') AS chapters,
            (SELECT COUNT(*) FROM conclave_delegates d JOIN conclave_registrations r ON r.id = d.registration_id
              WHERE r.conclave_id = c.id AND r.status <> 'cancelled') AS delegates,
            (SELECT COUNT(*) FROM conclave_registrations r WHERE r.conclave_id = c.id AND r.status = 'pending') AS pending,
            (SELECT COALESCE(SUM(r.total_amount), 0) FROM conclave_registrations r WHERE r.conclave_id = c.id AND r.status <> 'cancelled') AS expected,
            (SELECT COALESCE(SUM(r.total_amount), 0) FROM conclave_registrations r WHERE r.conclave_id = c.id AND r.status = 'paid') AS collected
     FROM conclaves c
     ORDER BY c.start_date DESC, c.id DESC`,
  );
  return rows.map((row) => ({
    ...toConclave(row),
    chapters: Number(row.chapters ?? 0),
    delegates: Number(row.delegates ?? 0),
    pending: Number(row.pending ?? 0),
    expected: Number(row.expected ?? 0),
    collected: Number(row.collected ?? 0),
  }));
}

export async function loadConclave(by: { id: number } | { slug: string }): Promise<Conclave | null> {
  const [row] = 'id' in by
    ? await query(`SELECT ${CONCLAVE_COLUMNS} FROM conclaves c WHERE c.id = ? LIMIT 1`, [by.id])
    : await query(`SELECT ${CONCLAVE_COLUMNS} FROM conclaves c WHERE c.slug = ? LIMIT 1`, [by.slug]);
  return row ? toConclave(row) : null;
}

export async function loadRegistrations(conclaveId: number): Promise<Registration[]> {
  const regs = await query(
    `SELECT id, conclave_id, reference_code, chapter_name, contact_name, email, phone, kind, status, total_amount,
            payment_ref, payment_proof_path, payment_submitted_at, paid_at, admin_note, created_at
     FROM conclave_registrations WHERE conclave_id = ? ORDER BY created_at DESC, id DESC`,
    [conclaveId],
  );
  const dels = await query(
    `SELECT d.id, d.registration_id, d.full_name, d.role, d.role_other, d.email, d.fee, d.checked_in_at
     FROM conclave_delegates d JOIN conclave_registrations r ON r.id = d.registration_id
     WHERE r.conclave_id = ? ORDER BY d.id ASC`,
    [conclaveId],
  );
  const byReg = new Map<number, Delegate[]>();
  for (const d of dels) {
    const list = byReg.get(Number(d.registration_id)) ?? [];
    list.push({
      id: Number(d.id),
      full_name: String(d.full_name),
      role: d.role as DelegateRole,
      role_other: (d.role_other as string | null) ?? null,
      email: (d.email as string | null) ?? null,
      fee: Number(d.fee ?? 0),
      checked_in_at: d.checked_in_at ? String(d.checked_in_at) : null,
    });
    byReg.set(Number(d.registration_id), list);
  }
  return regs.map((r) => ({
    id: Number(r.id),
    conclave_id: Number(r.conclave_id),
    reference_code: String(r.reference_code),
    chapter_name: String(r.chapter_name),
    contact_name: String(r.contact_name),
    email: (r.email as string | null) ?? null,
    phone: (r.phone as string | null) ?? null,
    kind: r.kind as RegistrationKind,
    status: r.status as RegistrationStatus,
    total_amount: Number(r.total_amount ?? 0),
    payment_ref: (r.payment_ref as string | null) ?? null,
    payment_proof_path: (r.payment_proof_path as string | null) ?? null,
    payment_submitted_at: r.payment_submitted_at ? String(r.payment_submitted_at) : null,
    paid_at: r.paid_at ? String(r.paid_at) : null,
    admin_note: (r.admin_note as string | null) ?? null,
    created_at: String(r.created_at),
    delegates: byReg.get(Number(r.id)) ?? [],
  }));
}

export function feeFor(c: Conclave, kind: RegistrationKind) {
  return kind === 'early_bird' ? c.early_bird_fee : c.walk_in_fee;
}

/**
 * Public (online) sign-up is allowed while registration is switched on, the conclave has not ended and
 * the early bird date (the online deadline) has not passed. After that, delegates register at the venue.
 */
export function isRegistrationOpen(c: Conclave, today = todayIsoDate()) {
  return c.registration_open && today <= c.end_date && !onlineDeadlinePassed(c, today);
}

export type ConclaveInput = Omit<Conclave, 'id' | 'payment_methods' | 'event_id'> & {
  payment_methods: PaymentMethod[];
  /** Post (and keep updated) an entry on the public Events calendar. */
  show_on_events: boolean;
};

export function parseConclaveBody(body: Record<string, unknown>): ConclaveInput | string {
  const level = (CONCLAVE_LEVELS as readonly string[]).includes(String(body.level)) ? (body.level as ConclaveLevel) : null;
  if (!level) return 'Choose the conclave level.';
  const name = sanitizeTitle(body.name) || LEVEL_LABEL[level];
  const start = parseDateOnly(body.start_date);
  const end = parseDateOnly(body.end_date) ?? start;
  if (!start || !end) return 'Enter the conclave dates.';
  if (end < start) return 'The end date is before the start date.';
  const earlyFee = parseAmount(body.early_bird_fee ?? 0);
  const walkFee = parseAmount(body.walk_in_fee ?? 0);
  if (earlyFee === null || walkFee === null) return 'Fees must be zero or more.';
  const earlyUntil = body.early_bird_until ? parseDateOnly(body.early_bird_until) : null;
  if (body.early_bird_until && !earlyUntil) return 'Enter a valid early bird deadline.';
  const slug = sanitizeSlug(body.slug) || sanitizeSlug(`${name}-${start.slice(0, 4)}`);
  if (!slug) return 'Enter a name.';
  return {
    name,
    slug,
    level,
    venue: sanitizeTitle(body.venue) || null,
    start_date: start,
    end_date: end,
    early_bird_fee: earlyFee,
    early_bird_until: earlyUntil,
    walk_in_fee: walkFee,
    registration_open: body.registration_open === true || body.registration_open === 'true',
    payment_methods: parsePaymentMethods(body.payment_methods),
    notes: sanitizeText(body.notes).slice(0, 2000) || null,
    show_on_events: body.show_on_events !== false && body.show_on_events !== 'false',
    image_urls: cleanImageUrls(body.image_urls, MAX_IMAGES).filter((u) => /^https?:\/\//i.test(u)),
  };
}

/**
 * Create, update or remove the conclave's entry on the Events calendar so admins enter it once.
 * The event is marked "important" and carries the venue, start date and notes.
 */
export async function syncConclaveEvent(tx: TxClient, conclaveId: number, input: ConclaveInput) {
  const [row] = await tx.query<{ event_id: number | null }>('SELECT event_id FROM conclaves WHERE id = ?', [conclaveId]);
  const eventId = row?.event_id ? Number(row.event_id) : null;
  if (!input.show_on_events) {
    if (eventId) {
      await tx.execute('UPDATE conclaves SET event_id = NULL WHERE id = ?', [conclaveId]);
      await tx.execute('DELETE FROM events WHERE id = ?', [eventId]);
    }
    return;
  }
  const until = new Date(`${input.end_date}T00:00:00`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' });
  const days = input.end_date !== input.start_date ? `Runs until ${until}. ` : '';
  const description = `${days}${input.notes ?? `Hosted by T. De Leon Chapter No. 47. Visiting chapters may register their delegates online.`}`.slice(0, 5000);
  const values = [input.name, input.start_date, 'Whole day', input.venue ?? 'To be announced', description];
  if (eventId) {
    const { rowCount } = await tx.execute(
      `UPDATE events SET title = ?, event_date = ?, event_time = ?, location = ?, description = ?, category = 'important' WHERE id = ?`,
      [...values, eventId],
    );
    if (rowCount > 0) return;
  }
  const { rows } = await tx.execute(
    `INSERT INTO events (title, event_date, event_time, location, description, category) VALUES (?, ?, ?, ?, ?, 'important') RETURNING id`,
    values,
  );
  await tx.execute('UPDATE conclaves SET event_id = ? WHERE id = ?', [Number(rows[0]?.id), conclaveId]);
}

export type OpenConclaveLink = {
  id: number;
  name: string;
  slug: string;
  level: ConclaveLevel;
  start_date: string;
  end_date: string;
  venue: string | null;
  event_id: number | null;
  image_url: string | null;
  image_urls: string[];
  early_bird_fee: number;
  early_bird_until: string | null;
  walk_in_fee: number;
  /** Online sign-up is open now (switched on and the early bird date not yet passed). */
  registration_open: boolean;
  /** Sign-up was switched on but the early bird date has passed: walk-in at the venue only. */
  online_closed: boolean;
  /** Chapters registered so far (not cancelled). */
  chapters: number;
  notes: string | null;
  payment_methods: PaymentMethod[];
};


/**
 * Conclaves that have not ended, for the public pages; `registration_open` says whether to show the Register
 * button. Empty when the table is missing or the DB is down.
 */
export async function loadOpenConclaves(): Promise<OpenConclaveLink[]> {
  try {
    const rows = await query(
      `SELECT c.id, c.name, c.slug, c.level, c.start_date, c.end_date, c.venue, c.event_id, c.image_urls, c.early_bird_fee,
              c.early_bird_until, c.walk_in_fee, c.registration_open, c.notes, c.payment_methods,
              (SELECT COUNT(*) FROM conclave_registrations r WHERE r.conclave_id = c.id AND r.status <> 'cancelled') AS chapters
       FROM conclaves c
       WHERE c.end_date >= ? ORDER BY c.start_date ASC`,
      [todayIsoDate()],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      slug: String(r.slug),
      level: r.level as ConclaveLevel,
      start_date: String(r.start_date),
      end_date: String(r.end_date),
      venue: (r.venue as string | null) ?? null,
      event_id: r.event_id ? Number(r.event_id) : null,
      image_url: parseImageUrls(r.image_urls, 1)[0] ?? null,
      image_urls: parseImageUrls(r.image_urls, MAX_IMAGES),
      early_bird_fee: Number(r.early_bird_fee ?? 0),
      early_bird_until: (r.early_bird_until as string | null) ?? null,
      walk_in_fee: Number(r.walk_in_fee ?? 0),
      registration_open: !!r.registration_open && !onlineDeadlinePassed({ early_bird_until: (r.early_bird_until as string | null) ?? null }),
      online_closed: !!r.registration_open && onlineDeadlinePassed({ early_bird_until: (r.early_bird_until as string | null) ?? null }),
      chapters: Number(r.chapters ?? 0),
      notes: (r.notes as string | null) ?? null,
      payment_methods: parsePaymentMethods(r.payment_methods),
    }));
  } catch {
    return [];
  }
}

/** Adds `register_url` to events linked to a conclave that is taking sign-ups. */
export function withRegisterUrls<T extends { id: number }>(events: T[], open: OpenConclaveLink[]): (T & { register_url?: string })[] {
  const byEvent = new Map(open.filter((c) => c.event_id && c.registration_open).map((c) => [c.event_id as number, `/conclave/${c.slug}`]));
  return events.map((e) => (byEvent.has(Number(e.id)) ? { ...e, register_url: byEvent.get(Number(e.id)) } : e));
}

export type DelegateInput = { full_name: string; role: DelegateRole; role_other: string | null; fee: number; email?: string | null };

/**
 * Delegate rows from a form. `defaultFee` applies when a row has no fee or when fees may not be
 * overridden (public sign-up). Blank names are skipped. Role "other" needs its own label.
 */
export function parseDelegates(raw: unknown, defaultFee: number, allowFee: boolean): DelegateInput[] | string {
  if (!Array.isArray(raw)) return 'Add at least one delegate.';
  const out: DelegateInput[] = [];
  for (const item of raw as Record<string, unknown>[]) {
    const fullName = sanitizeTitle(item?.full_name);
    if (!fullName) continue;
    const role = (DELEGATE_ROLES as readonly string[]).includes(String(item?.role)) ? (item.role as DelegateRole) : 'delegate';
    const roleOther = role === 'other' ? sanitizeTitle(item?.role_other).slice(0, 64) : '';
    if (role === 'other' && !roleOther) return `Type the role of ${fullName}.`;
    let fee = defaultFee;
    if (allowFee && item?.fee !== undefined && item?.fee !== null && String(item.fee).trim() !== '') {
      const parsed = parseAmount(item.fee);
      if (parsed === null) return `Fee for ${fullName} must be zero or more.`;
      fee = parsed;
    }
    out.push({ full_name: fullName, role, role_other: roleOther || null, fee });
  }
  if (out.length === 0) return 'Add at least one delegate.';
  if (out.length > MAX_DELEGATES) return `Up to ${MAX_DELEGATES} delegates per chapter.`;
  return out;
}

const totalOf = (delegates: DelegateInput[]) => Math.round(delegates.reduce((s, d) => s + d.fee, 0) * 100) / 100;

/** Conclave reference codes look like CV-7KQ2M (same alphabet as order codes). */
function conclaveCode() {
  return `CV-${generateReferenceCode().slice(5)}`;
}

type RegistrationInfo = {
  chapter_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  kind: RegistrationKind;
  admin_note?: string | null;
};

export async function insertRegistration(tx: TxClient, conclaveId: number, info: RegistrationInfo, delegates: DelegateInput[]) {
  const total = totalOf(delegates);
  let id = 0;
  let referenceCode = '';
  for (let attempt = 0; attempt < 5 && !id; attempt += 1) {
    referenceCode = conclaveCode();
    const { rows } = await tx.execute(
      `INSERT INTO conclave_registrations (conclave_id, reference_code, chapter_name, contact_name, email, phone, kind, total_amount, admin_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (reference_code) DO NOTHING
       RETURNING id`,
      [conclaveId, referenceCode, info.chapter_name, info.contact_name, info.email, info.phone, info.kind, total, info.admin_note ?? null],
    );
    id = Number(rows[0]?.id ?? 0);
  }
  if (!id) throw new Error('Could not allocate a reference code');
  await insertDelegates(tx, id, delegates);
  return { id, referenceCode, total, merged: false };
}

/**
 * One person signs up alone. They join their chapter's unpaid registration for this conclave when there is
 * one (same reference code, total goes up by their fee); otherwise a new registration starts for the chapter.
 */
export async function registerIndividual(tx: TxClient, conclaveId: number, info: RegistrationInfo, delegate: DelegateInput) {
  const [existing] = await tx.query<{ id: number; reference_code: string }>(
    `SELECT id, reference_code FROM conclave_registrations
     WHERE conclave_id = ? AND lower(trim(chapter_name)) = lower(trim(?)) AND status = 'pending'
     ORDER BY id ASC LIMIT 1 FOR UPDATE`,
    [conclaveId, info.chapter_name],
  );
  if (!existing) return insertRegistration(tx, conclaveId, info, [delegate]);
  await insertDelegates(tx, Number(existing.id), [delegate]);
  await tx.execute(
    `UPDATE conclave_registrations
     SET total_amount = (SELECT COALESCE(SUM(fee), 0) FROM conclave_delegates WHERE registration_id = ?), updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [existing.id, existing.id],
  );
  return { id: Number(existing.id), referenceCode: existing.reference_code, total: delegate.fee, merged: true };
}

export async function insertDelegates(tx: TxClient, registrationId: number, delegates: DelegateInput[]) {
  for (const d of delegates) {
    await tx.execute('INSERT INTO conclave_delegates (registration_id, full_name, role, role_other, fee, email) VALUES (?, ?, ?, ?, ?, ?)', [
      registrationId,
      d.full_name,
      d.role,
      d.role_other,
      d.fee,
      d.email ?? null,
    ]);
  }
}

/** Replace a registration's delegates (keeps check-ins and emails of names that stay) and recompute its total. */
export async function replaceDelegates(tx: TxClient, registrationId: number, delegates: DelegateInput[]) {
  const before = await tx.query<{ full_name: string; checked_in_at: string | null; email: string | null }>(
    'SELECT full_name, checked_in_at, email FROM conclave_delegates WHERE registration_id = ?',
    [registrationId],
  );
  const kept = new Map(before.map((d) => [d.full_name.toLowerCase(), d]));
  await tx.execute('DELETE FROM conclave_delegates WHERE registration_id = ?', [registrationId]);
  for (const d of delegates) {
    const prev = kept.get(d.full_name.toLowerCase());
    await tx.execute(
      'INSERT INTO conclave_delegates (registration_id, full_name, role, role_other, fee, email, checked_in_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [registrationId, d.full_name, d.role, d.role_other, d.fee, d.email ?? prev?.email ?? null, prev?.checked_in_at ?? null],
    );
  }
  await tx.execute('UPDATE conclave_registrations SET total_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    totalOf(delegates),
    registrationId,
  ]);
}

/**
 * Keep the Funds ledger in step with a registration: a paid registration has exactly one income row
 * (source type "events"), any other status has none.
 */
export async function syncLedger(tx: TxClient, registrationId: number) {
  const [reg] = await tx.query<Record<string, unknown>>(
    `SELECT r.id, r.status, r.total_amount, r.chapter_name, r.reference_code, r.fund_source_id, r.paid_at, c.name AS conclave_name
     FROM conclave_registrations r JOIN conclaves c ON c.id = r.conclave_id WHERE r.id = ?`,
    [registrationId],
  );
  if (!reg) return;
  const sourceId = reg.fund_source_id ? Number(reg.fund_source_id) : null;
  if (reg.status !== 'paid') {
    if (sourceId) {
      await tx.execute('UPDATE conclave_registrations SET fund_source_id = NULL WHERE id = ?', [registrationId]);
      await tx.execute('DELETE FROM fund_sources WHERE id = ?', [sourceId]);
    }
    return;
  }
  const title = `${reg.conclave_name} — ${reg.chapter_name}`.slice(0, 255);
  const description = `Conclave registration ${reg.reference_code}`;
  const amount = Number(reg.total_amount ?? 0);
  if (sourceId) {
    const { rowCount } = await tx.execute('UPDATE fund_sources SET title = ?, amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
      title,
      amount,
      sourceId,
    ]);
    if (rowCount > 0) return;
  }
  const { rows } = await tx.execute(
    `INSERT INTO fund_sources (title, amount, source_type, source_date, description)
     VALUES (?, ?, 'events', ?, ?) RETURNING id`,
    [title, amount, todayIsoDate(), description],
  );
  await tx.execute('UPDATE conclave_registrations SET fund_source_id = ? WHERE id = ?', [Number(rows[0]?.id), registrationId]);
}
