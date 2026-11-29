const MAX_TITLE = 255;
const MAX_TEXT = 8000;
const MAX_EMAIL = 255;
const MAX_PHONE = 64;

export function sanitizeTitle(v: unknown): string {
  const s = String(v ?? '').trim();
  return s.slice(0, MAX_TITLE);
}

export function sanitizeText(v: unknown): string {
  const s = String(v ?? '').trim();
  return s.slice(0, MAX_TEXT);
}

/** Parses amount; returns null if invalid or negative. */
export function parseAmount(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export const SOURCE_TYPES = ['donations', 'events', 'contributions', 'sponsors', 'other'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export function parseSourceType(v: unknown): SourceType | null {
  const s = String(v ?? '').toLowerCase();
  return SOURCE_TYPES.includes(s as SourceType) ? (s as SourceType) : null;
}

export const CAMPAIGN_STATUSES = ['draft', 'active', 'completed'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export function parseCampaignStatus(v: unknown): CampaignStatus | null {
  const s = String(v ?? '').toLowerCase();
  return CAMPAIGN_STATUSES.includes(s as CampaignStatus) ? (s as CampaignStatus) : null;
}

/** `general` = donation drive, `sale` = drive that sells products. */
export const CAMPAIGN_TYPES = ['general', 'sale'] as const;
export type CampaignType = (typeof CAMPAIGN_TYPES)[number];

export function parseCampaignType(v: unknown): CampaignType | null {
  const s = String(v ?? '').toLowerCase();
  if (s === 'tshirt') return 'sale';
  return CAMPAIGN_TYPES.includes(s as CampaignType) ? (s as CampaignType) : null;
}

export const ORDER_STATUSES = ['pending', 'paid', 'ready', 'claimed', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function parseOrderStatus(v: unknown): OrderStatus | null {
  const s = String(v ?? '').toLowerCase();
  return ORDER_STATUSES.includes(s as OrderStatus) ? (s as OrderStatus) : null;
}

export function parseDateOnly(v: unknown): string | null {
  const s = String(v ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? null : s;
}

/** Optional label when source_type is `other` (max 255 chars). */
export function sanitizeSourceSpecify(v: unknown): string | null {
  const s = String(v ?? '').trim().slice(0, 255);
  return s || null;
}

export function sanitizeSlug(v: unknown): string {
  const s = String(v ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, MAX_TITLE);
}

/**
 * Choices a buyer picks for a product (sizes, flavors, colors...).
 * Accepts an array, a JSON array string or a comma list. Keeps the admin's casing.
 */
export function parseProductOptions(value: unknown): string[] {
  let raw: unknown[] = [];
  if (Array.isArray(value)) {
    raw = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        raw = Array.isArray(parsed) ? parsed : [];
      } catch {
        raw = trimmed.split(',');
      }
    } else if (trimmed) {
      raw = trimmed.split(',');
    }
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const clean = String(entry ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 30) break;
  }
  return out;
}

export function parsePositiveInt(value: unknown, max = 999): number | null {
  const n = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isInteger(n) || n < 1 || n > max) return null;
  return n;
}

export function sanitizeEmail(value: unknown): string {
  return String(value ?? '').trim().toLowerCase().slice(0, MAX_EMAIL);
}

export function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function sanitizePhone(value: unknown): string {
  return String(value ?? '').trim().slice(0, MAX_PHONE);
}
