import 'server-only';

import { parseCampaignImageUrls, serializeCampaignImageUrls } from '@/lib/campaignImages';
import { loadProducts, parsePaymentMethods, RAISED_SQL, type PaymentMethod } from '@/lib/campaigns';
import { query, type TxClient } from '@/lib/db';
import {
  parseAmount,
  parseCampaignStatus,
  parseCampaignType,
  parseDateOnly,
  parseProductOptions,
  sanitizeSlug,
  sanitizeText,
  sanitizeTitle,
  type CampaignStatus,
  type CampaignType,
} from '@/lib/fundsValidation';

export const ADMIN_CAMPAIGN_SELECT = `SELECT c.id, c.name, c.slug, c.goal_amount, c.start_date, c.end_date, c.status, c.campaign_type,
       c.summary, c.description, c.cover_image_url, c.image_urls, c.payment_methods, c.created_at, c.updated_at,
       ${RAISED_SQL} AS raised,
       COALESCE((SELECT SUM(amount) FROM disbursements WHERE campaign_id = c.id), 0) AS expenses,
       COALESCE((SELECT COUNT(*) FROM campaign_orders WHERE campaign_id = c.id AND status <> 'cancelled'), 0) AS order_count,
       COALESCE((SELECT COUNT(*) FROM campaign_orders WHERE campaign_id = c.id AND status = 'pending'), 0) AS pending_count,
       COALESCE((SELECT SUM(i.quantity) FROM campaign_order_items i JOIN campaign_orders o ON o.id = i.order_id
                 WHERE o.campaign_id = c.id AND o.status <> 'cancelled'), 0) AS items_sold
FROM campaigns c`;

export async function loadAdminCampaigns(where = '', params: (string | number)[] = []) {
  const rows = await query(`${ADMIN_CAMPAIGN_SELECT} ${where} ORDER BY c.created_at DESC, c.id DESC`, params);
  const products = await loadProducts(rows.map((r) => Number(r.id)));
  return rows.map((row) => ({
    ...row,
    goal_amount: Number(row.goal_amount ?? 0),
    cover_image_url: row.cover_image_url != null ? String(row.cover_image_url) : null,
    image_urls: parseCampaignImageUrls(row.image_urls, row.cover_image_url),
    payment_methods: parsePaymentMethods(row.payment_methods),
    raised: Number(row.raised ?? 0),
    expenses: Number(row.expenses ?? 0),
    order_count: Number(row.order_count ?? 0),
    pending_count: Number(row.pending_count ?? 0),
    items_sold: Number(row.items_sold ?? 0),
    products: products.filter((p) => p.campaign_id === Number(row.id)),
  }));
}

async function ensureUniqueSlug(tx: TxClient, rawSlug: unknown, fallbackName: string, excludeId?: number) {
  const base = sanitizeSlug(rawSlug) || sanitizeSlug(fallbackName) || 'fundraiser';
  let candidate = base;
  for (let suffix = 2; ; suffix += 1) {
    const rows = await tx.query('SELECT id FROM campaigns WHERE slug = ? AND id <> ? LIMIT 1', [candidate, excludeId ?? -1]);
    if (rows.length === 0) return candidate;
    candidate = `${base}-${suffix}`;
  }
}

export type ProductInput = {
  id: number | null;
  name: string;
  description: string | null;
  price: number;
  image_urls: string[];
  option_label: string | null;
  options: string[];
  stock_limit: number | null;
  is_active: boolean;
};

export type CampaignInput = {
  name: string;
  slugInput: unknown;
  goal: number;
  start: string;
  end: string;
  status: CampaignStatus;
  campaignType: CampaignType;
  summary: string | null;
  description: string | null;
  imageUrls: string[];
  paymentMethods: PaymentMethod[];
  products: ProductInput[];
};

/** Returns the parsed body, or an error message for the admin. */
export function parseCampaignBody(body: Record<string, unknown>): CampaignInput | string {
  const campaignType = parseCampaignType(body.campaign_type) || 'general';
  const firstProduct = (Array.isArray(body.products) ? body.products[0] : null) as Record<string, unknown> | null;
  // A product sale has one item, so its name doubles as the fundraiser name.
  const name = sanitizeTitle(body.name) || (campaignType === 'sale' ? sanitizeTitle(firstProduct?.name) : '');
  if (!name) return campaignType === 'sale' ? 'Give the item a name.' : 'Give the fundraiser a name.';

  const goalRaw = String(body.goal_amount ?? '').trim();
  let goal = parseAmount(body.goal_amount);
  if (campaignType === 'sale' && goalRaw === '') {
    // Optional for sales: default to selling out the stock (0 when stock is unlimited).
    const price = parseAmount(firstProduct?.price) ?? 0;
    const stock = Number.parseInt(String(firstProduct?.stock_limit ?? ''), 10);
    goal = Number.isInteger(stock) && stock > 0 ? Math.round(price * stock * 100) / 100 : 0;
  } else if (goal === null || goal === 0) {
    return 'Enter a goal amount above zero.';
  }

  const start = parseDateOnly(body.start_date);
  const end = parseDateOnly(body.end_date);
  if (!start || !end) return 'Pick a start and end date.';
  if (end < start) return 'The end date must be on or after the start date.';

  const imageUrls = parseCampaignImageUrls(body.image_urls, body.cover_image_url);

  const products: ProductInput[] = [];
  // One product per drive.
  const rawProducts = Array.isArray(body.products) ? body.products.slice(0, 1) : [];
  if (campaignType === 'sale') {
    for (const raw of rawProducts as Record<string, unknown>[]) {
      const pName = sanitizeTitle(raw.name);
      if (!pName) return 'Give the product a name.';
      const price = parseAmount(raw.price);
      if (price === null || price <= 0) return `Enter a price for ${pName}.`;
      const optionLabel = sanitizeTitle(raw.option_label).slice(0, 64) || null;
      const options = optionLabel ? parseProductOptions(raw.options) : [];
      if (optionLabel && options.length === 0) return `Add at least one ${optionLabel.toLowerCase()} for ${pName}, or turn off the choice.`;
      const stockRaw = raw.stock_limit;
      const stock = stockRaw === '' || stockRaw == null ? null : Number.parseInt(String(stockRaw), 10);
      if (stock != null && (!Number.isInteger(stock) || stock < 0)) return `Stock for ${pName} must be a whole number.`;
      products.push({
        id: Number.isInteger(Number(raw.id)) && Number(raw.id) > 0 ? Number(raw.id) : null,
        name: pName,
        description: sanitizeText(raw.description).slice(0, 2000) || null,
        price,
        image_urls: parseCampaignImageUrls(raw.image_urls),
        option_label: optionLabel,
        options,
        stock_limit: stock,
        is_active: raw.is_active !== false,
      });
    }
    if (!products.some((p) => p.is_active) && parseCampaignStatus(body.status) === 'active') {
      return 'Add the product before opening the sale.';
    }
  }

  return {
    name,
    slugInput: body.slug,
    goal,
    start,
    end,
    status: parseCampaignStatus(body.status) || 'active',
    campaignType,
    summary: sanitizeText(body.summary || '').slice(0, 600) || null,
    description: sanitizeText(body.description) || null,
    imageUrls,
    paymentMethods: campaignType === 'sale' ? parsePaymentMethods(body.payment_methods) : [],
    products,
  };
}

/** Insert or update the campaign row and sync its products. Returns the campaign id. */
export async function saveCampaign(tx: TxClient, input: CampaignInput, id?: number): Promise<number> {
  const slug = input.campaignType === 'sale' ? await ensureUniqueSlug(tx, input.slugInput, input.name, id) : null;
  const values = [
    input.name,
    slug,
    input.goal,
    input.start,
    input.end,
    input.status,
    input.campaignType,
    input.summary,
    input.description,
    input.imageUrls[0] || null,
    serializeCampaignImageUrls(input.imageUrls),
    input.paymentMethods.length ? JSON.stringify(input.paymentMethods) : null,
  ];

  let campaignId = id ?? 0;
  if (id) {
    const { rowCount } = await tx.execute(
      `UPDATE campaigns
       SET name=?, slug=?, goal_amount=?, start_date=?, end_date=?, status=?, campaign_type=?, summary=?, description=?,
           cover_image_url=?, image_urls=?, payment_methods=?, updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [...values, id],
    );
    if (!rowCount) throw new Error('NOT_FOUND');
  } else {
    const { rows } = await tx.execute(
      `INSERT INTO campaigns
        (name, slug, goal_amount, start_date, end_date, status, campaign_type, summary, description, cover_image_url, image_urls, payment_methods)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      values,
    );
    campaignId = Number(rows[0]?.id ?? 0);
  }

  if (input.campaignType !== 'sale') return campaignId;

  const existing = await tx.query<{ id: number; used: number }>(
    `SELECT p.id, (SELECT COUNT(*) FROM campaign_order_items i WHERE i.product_id = p.id) AS used
     FROM campaign_products p WHERE p.campaign_id = ?`,
    [campaignId],
  );
  const keep = new Set<number>();

  for (const [index, p] of input.products.entries()) {
    const productValues = [
      p.name,
      p.description,
      p.price,
      serializeCampaignImageUrls(p.image_urls),
      p.option_label,
      p.option_label ? JSON.stringify(p.options) : null,
      p.stock_limit,
      index,
      p.is_active,
    ];
    const owned = p.id != null && existing.some((e) => Number(e.id) === p.id);
    if (owned) {
      keep.add(p.id!);
      await tx.execute(
        `UPDATE campaign_products
         SET name=?, description=?, price=?, image_urls=?, option_label=?, options=?, stock_limit=?, sort_order=?, is_active=?,
             updated_at=CURRENT_TIMESTAMP
         WHERE id=? AND campaign_id=?`,
        [...productValues, p.id!, campaignId],
      );
    } else {
      await tx.execute(
        `INSERT INTO campaign_products
          (name, description, price, image_urls, option_label, options, stock_limit, sort_order, is_active, campaign_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...productValues, campaignId],
      );
    }
  }

  // Removed products: delete if never ordered, otherwise hide them so old orders stay intact.
  for (const e of existing) {
    if (keep.has(Number(e.id))) continue;
    if (Number(e.used) > 0) {
      await tx.execute('UPDATE campaign_products SET is_active = FALSE WHERE id = ?', [e.id]);
    } else {
      await tx.execute('DELETE FROM campaign_products WHERE id = ?', [e.id]);
    }
  }

  return campaignId;
}
