import 'server-only';

import { parseCampaignImageUrls } from '@/lib/campaignImages';
import { query } from '@/lib/db';
import { parseProductOptions } from '@/lib/fundsValidation';

export type CampaignProduct = {
  id: number;
  campaign_id: number;
  name: string;
  description: string | null;
  price: number;
  image_urls: string[];
  option_label: string | null;
  options: string[];
  stock_limit: number | null;
  /** Units reserved by orders that are not cancelled. */
  sold: number;
  /** null = unlimited. */
  remaining: number | null;
  sort_order: number;
  is_active: boolean;
};

export type PaymentMethod = {
  label: string;
  account_name: string | null;
  account_number: string | null;
  qr_url: string | null;
};

const clean = (v: unknown, max: number) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  return t || null;
};

/** Payment QR codes saved on a drive (JSON array). Invalid entries are dropped; max 6. */
export function parsePaymentMethods(value: unknown): PaymentMethod[] {
  let raw: unknown = value;
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value);
    } catch {
      raw = [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m: Record<string, unknown>) => {
      const qr = clean(m?.qr_url, 512);
      return {
        label: clean(m?.label, 40) ?? 'Payment',
        account_name: clean(m?.account_name, 120),
        account_number: clean(m?.account_number, 60),
        qr_url: qr && /^https?:\/\//i.test(qr) ? qr : null,
      };
    })
    .filter((m) => m.qr_url || m.account_number)
    .slice(0, 6);
}

export type PublicCampaign = {
  id: number;
  name: string;
  slug: string;
  summary: string | null;
  description: string | null;
  campaign_type: 'general' | 'sale';
  status: string;
  start_date: string;
  end_date: string;
  goal_amount: number;
  raised: number;
  /** Orders placed for this drive, excluding cancelled ones. */
  orders: number;
  image_urls: string[];
  payment_methods: PaymentMethod[];
  products: CampaignProduct[];
  /** True when orders can be placed today. */
  is_open: boolean;
};

/** Paid + claimed orders plus linked fund sources. Pending orders are not money yet. */
export const RAISED_SQL = `COALESCE((SELECT SUM(amount) FROM fund_sources WHERE campaign_id = c.id), 0)
  + COALESCE((SELECT SUM(total_amount) FROM campaign_orders
              WHERE campaign_id = c.id AND status IN ('paid', 'ready', 'claimed')), 0)`;

export function todayIsoDate(): string {
  // Chapter is in the Philippines; use Manila's calendar day for order windows.
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
}

export function normalizeProductRow(row: Record<string, unknown>): CampaignProduct {
  const stock = row.stock_limit == null ? null : Number(row.stock_limit);
  const sold = Number(row.sold ?? 0);
  return {
    id: Number(row.id),
    campaign_id: Number(row.campaign_id),
    name: String(row.name ?? ''),
    description: row.description != null ? String(row.description) : null,
    price: Number(row.price ?? 0),
    image_urls: parseCampaignImageUrls(row.image_urls),
    option_label: row.option_label ? String(row.option_label) : null,
    options: row.option_label ? parseProductOptions(row.options) : [],
    stock_limit: stock,
    sold,
    remaining: stock == null ? null : Math.max(stock - sold, 0),
    sort_order: Number(row.sort_order ?? 0),
    is_active: row.is_active === true || row.is_active === 't',
  };
}

export const PRODUCT_SELECT = `SELECT p.id, p.campaign_id, p.name, p.description, p.price, p.image_urls, p.option_label,
       p.options, p.stock_limit, p.sort_order, p.is_active,
       COALESCE((SELECT SUM(i.quantity) FROM campaign_order_items i
                 JOIN campaign_orders o ON o.id = i.order_id
                 WHERE i.product_id = p.id AND o.status <> 'cancelled'), 0) AS sold
FROM campaign_products p`;

export async function loadProducts(campaignIds: number[], activeOnly = false): Promise<CampaignProduct[]> {
  if (campaignIds.length === 0) return [];
  const placeholders = campaignIds.map(() => '?').join(', ');
  const rows = await query(
    `${PRODUCT_SELECT}
     WHERE p.campaign_id IN (${placeholders}) ${activeOnly ? 'AND p.is_active = TRUE' : ''}
     ORDER BY p.sort_order ASC, p.id ASC`,
    campaignIds,
  );
  return rows.map(normalizeProductRow);
}

function toPublicCampaign(row: Record<string, unknown>, products: CampaignProduct[]): PublicCampaign {
  const today = todayIsoDate();
  const start = String(row.start_date);
  const end = String(row.end_date);
  return {
    id: Number(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    summary: row.summary != null ? String(row.summary) : null,
    description: row.description != null ? String(row.description) : null,
    campaign_type: row.campaign_type === 'sale' ? 'sale' : 'general',
    status: String(row.status),
    start_date: start,
    end_date: end,
    goal_amount: Number(row.goal_amount ?? 0),
    raised: Number(row.raised ?? 0),
    orders: Number(row.order_count ?? 0),
    image_urls: parseCampaignImageUrls(row.image_urls, row.cover_image_url),
    payment_methods: parsePaymentMethods(row.payment_methods),
    products: products.filter((p) => p.campaign_id === Number(row.id)),
    is_open: row.status === 'active' && today >= start && today <= end,
  };
}

const CAMPAIGN_SELECT = `SELECT c.id, c.name, c.slug, c.summary, c.description, c.campaign_type, c.status,
       c.start_date, c.end_date, c.goal_amount, c.image_urls, c.cover_image_url, c.payment_methods, ${RAISED_SQL} AS raised,
       (SELECT COUNT(*) FROM campaign_orders WHERE campaign_id = c.id AND status <> 'cancelled') AS order_count
FROM campaigns c`;

/** Product sales that are live (or opening soon) — what the landing page shows. */
export async function loadActiveCampaigns(): Promise<PublicCampaign[]> {
  try {
    const rows = await query(
      `${CAMPAIGN_SELECT}
       WHERE c.campaign_type = 'sale' AND c.status = 'active' AND c.slug IS NOT NULL AND c.end_date >= ?
       ORDER BY c.start_date ASC, c.id DESC
       LIMIT 6`,
      [todayIsoDate()],
    );
    const products = await loadProducts(rows.map((r) => Number(r.id)), true);
    return rows.map((r) => toPublicCampaign(r, products)).filter((c) => c.products.length > 0);
  } catch (error) {
    console.error('[campaigns] loadActiveCampaigns failed:', error);
    return [];
  }
}

export async function loadCampaignBySlug(slug: string): Promise<PublicCampaign | null> {
  const rows = await query(
    `${CAMPAIGN_SELECT}
     WHERE c.slug = ? AND c.campaign_type = 'sale' AND c.status <> 'draft'
     LIMIT 1`,
    [slug],
  );
  if (!rows.length) return null;
  const products = await loadProducts([Number(rows[0].id)], true);
  return toPublicCampaign(rows[0], products);
}

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateReferenceCode(): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += REF_ALPHABET[Math.floor(Math.random() * REF_ALPHABET.length)];
  }
  return `DM47-${code}`;
}
