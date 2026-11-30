import 'server-only';

import { query } from '@/lib/db';
import { sortOfficersByRank } from '@/lib/officerRank';

export type TermStatus = 'open' | 'closed';

export type TermRow = {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  opening_balance: number;
  turnover_amount: number | null;
  turnover_note: string | null;
  highlights: string | null;
  status: TermStatus;
  closed_at: string | null;
};

export type TermOfficer = {
  id: number;
  term_id: number;
  name: string;
  position: string;
  photo_url: string | null;
  is_outstanding: boolean;
  citation: string | null;
  sort_order: number;
};

export type TermFinances = {
  opening: number;
  fundSources: number;
  orders: number;
  income: number;
  expenses: number;
  ending: number;
  incomeBySource: { label: string; total: number }[];
  expensesByCategory: { label: string; total: number }[];
};

export type TermSummary = TermRow & {
  finances: TermFinances;
  officerCount: number;
  outstandingCount: number;
  masterCouncilor: string | null;
  officerNames: string[];
};
export type TermReport = TermRow & { finances: TermFinances; officers: TermOfficer[] };

const money = (value: unknown) => Math.round(Number(value ?? 0) * 100) / 100;

const SOURCE_LABELS: Record<string, string> = {
  donations: 'Donations',
  events: 'Events',
  contributions: 'Contributions',
  sponsors: 'Sponsors',
  other: 'Other',
};

function normalizeTerm(row: Record<string, unknown>): TermRow {
  return {
    id: Number(row.id),
    title: String(row.title ?? ''),
    start_date: String(row.start_date ?? ''),
    end_date: String(row.end_date ?? ''),
    opening_balance: money(row.opening_balance),
    turnover_amount: row.turnover_amount == null ? null : money(row.turnover_amount),
    turnover_note: (row.turnover_note as string | null) ?? null,
    highlights: (row.highlights as string | null) ?? null,
    status: row.status === 'closed' ? 'closed' : 'open',
    closed_at: row.closed_at ? String(row.closed_at) : null,
  };
}

const TERM_COLUMNS =
  'id, title, start_date, end_date, opening_balance, turnover_amount, turnover_note, highlights, status, closed_at';

/** Money in and out of the chapter ledger between the term's start and end dates (inclusive). */
export async function termFinances(term: Pick<TermRow, 'start_date' | 'end_date' | 'opening_balance'>): Promise<TermFinances> {
  const range = [term.start_date, term.end_date];
  const [sources, orders, expenses, bySource, byCategory] = await Promise.all([
    query<{ s: unknown }>('SELECT COALESCE(SUM(amount),0) AS s FROM fund_sources WHERE source_date BETWEEN ? AND ?', range),
    query<{ s: unknown }>(
      `SELECT COALESCE(SUM(total_amount),0) AS s FROM campaign_orders
       WHERE status IN ('paid', 'ready', 'claimed') AND COALESCE(paid_at, created_at)::date BETWEEN ? AND ?`,
      range,
    ),
    query<{ s: unknown }>('SELECT COALESCE(SUM(amount),0) AS s FROM disbursements WHERE disbursement_date BETWEEN ? AND ?', range),
    query<{ label: string; total: unknown }>(
      `SELECT source_type AS label, COALESCE(SUM(amount),0) AS total FROM fund_sources
       WHERE source_date BETWEEN ? AND ? GROUP BY source_type ORDER BY total DESC`,
      range,
    ),
    query<{ label: string; total: unknown }>(
      `SELECT category AS label, COALESCE(SUM(amount),0) AS total FROM disbursements
       WHERE disbursement_date BETWEEN ? AND ? GROUP BY category ORDER BY total DESC`,
      range,
    ),
  ]);

  const fundSources = money(sources[0]?.s);
  const orderTotal = money(orders[0]?.s);
  const income = money(fundSources + orderTotal);
  const spent = money(expenses[0]?.s);
  const incomeBySource = bySource.map((r) => ({ label: SOURCE_LABELS[r.label] ?? r.label, total: money(r.total) }));
  if (orderTotal > 0) incomeBySource.push({ label: 'Fundraiser orders', total: orderTotal });

  return {
    opening: term.opening_balance,
    fundSources,
    orders: orderTotal,
    income,
    expenses: spent,
    ending: money(term.opening_balance + income - spent),
    incomeBySource: incomeBySource.sort((a, b) => b.total - a.total),
    expensesByCategory: byCategory.map((r) => ({ label: r.label, total: money(r.total) })),
  };
}

export type TermLedger = {
  sources: { id: number; title: string; amount: number; source_type: string; source_specify: string | null; source_date: string }[];
  orders: { drive: string; count: number; amount: number }[];
  disbursements: { id: number; title: string; amount: number; category: string; purpose: string | null; disbursement_date: string }[];
};

/**
 * Itemized ledger rows inside the term's dates (inclusive), for the detailed report's annexes.
 * Uses the same date and status rules as `termFinances`, so the annex totals match its figures.
 */
export async function termLedger(term: Pick<TermRow, 'start_date' | 'end_date'>): Promise<TermLedger> {
  const range = [term.start_date, term.end_date];
  const [sources, orders, disbursements] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, title, amount, source_type, source_specify, source_date FROM fund_sources
       WHERE source_date BETWEEN ? AND ? ORDER BY source_date, id`,
      range,
    ),
    query<Record<string, unknown>>(
      `SELECT COALESCE(c.name, 'Fundraiser') AS drive, COUNT(*) AS count, COALESCE(SUM(o.total_amount),0) AS amount
       FROM campaign_orders o LEFT JOIN campaigns c ON c.id = o.campaign_id
       WHERE o.status IN ('paid', 'ready', 'claimed') AND COALESCE(o.paid_at, o.created_at)::date BETWEEN ? AND ?
       GROUP BY c.name ORDER BY amount DESC`,
      range,
    ),
    query<Record<string, unknown>>(
      `SELECT id, title, amount, category, purpose, disbursement_date FROM disbursements
       WHERE disbursement_date BETWEEN ? AND ? ORDER BY disbursement_date, id`,
      range,
    ),
  ]);
  return {
    sources: sources.map((r) => ({
      id: Number(r.id),
      title: String(r.title ?? ''),
      amount: money(r.amount),
      source_type: SOURCE_LABELS[String(r.source_type)] ?? String(r.source_type ?? ''),
      source_specify: (r.source_specify as string | null) ?? null,
      source_date: String(r.source_date ?? ''),
    })),
    orders: orders.map((r) => ({ drive: String(r.drive), count: Number(r.count ?? 0), amount: money(r.amount) })),
    disbursements: disbursements.map((r) => ({
      id: Number(r.id),
      title: String(r.title ?? ''),
      amount: money(r.amount),
      category: String(r.category ?? ''),
      purpose: (r.purpose as string | null) ?? null,
      disbursement_date: String(r.disbursement_date ?? ''),
    })),
  };
}

export async function listTermSummaries(): Promise<TermSummary[]> {
  const rows = await query(`SELECT ${TERM_COLUMNS} FROM officer_terms ORDER BY start_date DESC, id DESC`);
  const counts = await query<{ term_id: number; total: number; outstanding: number }>(
    `SELECT term_id, COUNT(*) AS total, COUNT(*) FILTER (WHERE is_outstanding) AS outstanding
     FROM term_officers GROUP BY term_id`,
  );
  const countMap = new Map(counts.map((c) => [Number(c.term_id), c]));
  const masters = await query<{ term_id: number; name: string }>(
    `SELECT DISTINCT ON (term_id) term_id, name FROM term_officers
     WHERE LOWER(TRIM(position)) = 'master councilor' ORDER BY term_id, sort_order, id`,
  );
  const masterMap = new Map(masters.map((m) => [Number(m.term_id), m.name]));
  const names = await query<{ term_id: number; name: string }>('SELECT term_id, name FROM term_officers ORDER BY sort_order, id');
  const namesMap = new Map<number, string[]>();
  for (const n of names) namesMap.set(Number(n.term_id), [...(namesMap.get(Number(n.term_id)) ?? []), n.name]);
  return Promise.all(
    rows.map(async (row) => {
      const term = normalizeTerm(row);
      const c = countMap.get(term.id);
      return {
        ...term,
        finances: await termFinances(term),
        officerCount: Number(c?.total ?? 0),
        outstandingCount: Number(c?.outstanding ?? 0),
        masterCouncilor: masterMap.get(term.id) ?? null,
        officerNames: namesMap.get(term.id) ?? [],
      };
    }),
  );
}

export async function getTermRow(id: number): Promise<TermRow | null> {
  const rows = await query(`SELECT ${TERM_COLUMNS} FROM officer_terms WHERE id = ? LIMIT 1`, [id]);
  return rows[0] ? normalizeTerm(rows[0]) : null;
}

export async function getTermReport(id: number): Promise<TermReport | null> {
  const term = await getTermRow(id);
  if (!term) return null;
  const officers = await query<TermOfficer>(
    `SELECT id, term_id, name, position, photo_url, is_outstanding, citation, sort_order
     FROM term_officers WHERE term_id = ? ORDER BY sort_order, id`,
    [id],
  );
  return { ...term, finances: await termFinances(term), officers };
}

/** Turnover of the most recently closed term: the default opening balance for a new term. */
export async function lastTurnover(): Promise<number> {
  const rows = await query<{ turnover_amount: unknown }>(
    "SELECT turnover_amount FROM officer_terms WHERE status = 'closed' ORDER BY end_date DESC, id DESC LIMIT 1",
  );
  return money(rows[0]?.turnover_amount);
}

export type OutstandingOfficer = { name: string; position: string; photo_url: string | null; citation: string | null; term: string };

/** Outstanding officers of closed terms, newest term first, for the public officers page. */
export async function listOutstandingOfficers(): Promise<OutstandingOfficer[]> {
  const rows = await query<OutstandingOfficer & { end_date: string }>(
    `SELECT o.name, o.position, o.photo_url, o.citation, t.title AS term, t.end_date
     FROM term_officers o JOIN officer_terms t ON t.id = o.term_id
     WHERE o.is_outstanding AND t.status = 'closed'
     ORDER BY t.end_date DESC, o.sort_order, o.id`,
  );
  const byTerm = new Map<string, OutstandingOfficer[]>();
  for (const row of rows) {
    const list = byTerm.get(row.term) ?? [];
    list.push({ name: row.name, position: row.position, photo_url: row.photo_url, citation: row.citation, term: row.term });
    byTerm.set(row.term, list);
  }
  return [...byTerm.values()].flatMap((list) => sortOfficersByRank(list));
}
