import { generateReferenceCode } from '@/lib/campaigns';
import { withTransaction } from '@/lib/db';
import { parsePositiveInt, parseProductOptions } from '@/lib/fundsValidation';

type ProductRow = {
  id: number;
  name: string;
  price: string | number;
  option_label: string | null;
  options: string | null;
  stock_limit: number | null;
  is_active: boolean;
};

export class OrderError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const MAX_LINES = 20;
export const MAX_QTY = 24;

export type WantedLine = { productId: number; option: string | null; quantity: number };

/** Reads `items` from a request body and merges duplicate lines (same product + option). Throws OrderError. */
export function parseOrderLines(rawItems: unknown, maxQty = MAX_QTY): WantedLine[] {
  const list = Array.isArray(rawItems) ? rawItems.slice(0, MAX_LINES) : [];
  if (list.length === 0) throw new OrderError('Your order is empty.');
  const wanted = new Map<string, WantedLine>();
  for (const raw of list as Record<string, unknown>[]) {
    const productId = Number(raw?.productId);
    const quantity = parsePositiveInt(raw?.quantity, maxQty);
    if (!Number.isInteger(productId) || !quantity) {
      throw new OrderError(`Each item needs a quantity from 1 to ${maxQty}.`);
    }
    const option = raw?.option ? String(raw.option).trim().slice(0, 40) : null;
    const key = `${productId}::${option ?? ''}`;
    const prev = wanted.get(key);
    wanted.set(key, { productId, option, quantity: (prev?.quantity ?? 0) + quantity });
  }
  return [...wanted.values()];
}

export type OrderBuyer = {
  name: string;
  chapter: string | null;
  email: string;
  phone: string | null;
  notes: string | null;
  idPhotoPath?: string | null;
  adminNote?: string | null;
};

/**
 * Checks stock and options, then inserts the order and its items in one transaction.
 * `status` is 'pending' for buyers; admins may record an order as already paid.
 */
export async function placeCampaignOrder(
  campaignId: number,
  buyer: OrderBuyer,
  wanted: WantedLine[],
  status: 'pending' | 'paid' = 'pending',
) {
  return withTransaction(async (tx) => {
    const ids = [...new Set(wanted.map((w) => w.productId))];
    // Lock the product rows so two buyers cannot both take the last unit.
    const products = await tx.query<ProductRow>(
      `SELECT id, name, price, option_label, options, stock_limit, is_active
       FROM campaign_products
       WHERE campaign_id = ? AND id IN (${ids.map(() => '?').join(', ')})
       FOR UPDATE`,
      [campaignId, ...ids],
    );
    const byId = new Map(products.map((p) => [Number(p.id), p]));

    const soldRows = await tx.query<{ product_id: number; sold: number }>(
      `SELECT i.product_id, COALESCE(SUM(i.quantity), 0)::int AS sold
       FROM campaign_order_items i JOIN campaign_orders o ON o.id = i.order_id
       WHERE o.status <> 'cancelled' AND i.product_id IN (${ids.map(() => '?').join(', ')})
       GROUP BY i.product_id`,
      ids,
    );
    const sold = new Map(soldRows.map((r) => [Number(r.product_id), Number(r.sold)]));
    const takenNow = new Map<number, number>();

    const lines = wanted.map((w) => {
      const product = byId.get(w.productId);
      if (!product || !product.is_active) throw new OrderError('One of the items is no longer available.', 409);

      let optionValue: string | null = null;
      if (product.option_label) {
        const allowed = parseProductOptions(product.options);
        const match = allowed.find((o) => o.toLowerCase() === (w.option ?? '').toLowerCase());
        if (allowed.length > 0 && !match) {
          throw new OrderError(`Please choose a ${product.option_label.toLowerCase()} for ${product.name}.`);
        }
        optionValue = match ?? null;
      }

      const taken = (takenNow.get(product.id) ?? 0) + w.quantity;
      takenNow.set(product.id, taken);
      if (product.stock_limit != null) {
        const left = product.stock_limit - (sold.get(product.id) ?? 0);
        if (taken > left) {
          throw new OrderError(left > 0 ? `Only ${left} ${product.name} left.` : `${product.name} is sold out.`, 409);
        }
      }

      const unitPrice = Number(product.price);
      return {
        product_id: product.id,
        product_name: product.name,
        option_label: product.option_label,
        option_value: optionValue,
        quantity: w.quantity,
        unit_price: unitPrice,
        line_total: Math.round(unitPrice * w.quantity * 100) / 100,
      };
    });

    const total = Math.round(lines.reduce((sum, l) => sum + l.line_total, 0) * 100) / 100;

    let orderId = 0;
    let referenceCode = '';
    for (let attempt = 0; attempt < 5 && !orderId; attempt += 1) {
      referenceCode = generateReferenceCode();
      const { rows } = await tx.execute(
        `INSERT INTO campaign_orders (campaign_id, brother_name, buyer_chapter, email, phone, total_amount, notes, id_photo_path, admin_note, status, reference_code, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${status === 'paid' ? 'CURRENT_TIMESTAMP' : 'NULL'})
         ON CONFLICT (reference_code) DO NOTHING
         RETURNING id`,
        [
          campaignId,
          buyer.name,
          buyer.chapter,
          buyer.email,
          buyer.phone,
          total,
          buyer.notes,
          buyer.idPhotoPath ?? null,
          buyer.adminNote ?? null,
          status,
          referenceCode,
        ],
      );
      orderId = Number(rows[0]?.id ?? 0);
    }
    if (!orderId) throw new Error('Could not allocate a reference code');

    for (const l of lines) {
      await tx.execute(
        `INSERT INTO campaign_order_items (order_id, product_id, product_name, option_value, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderId, l.product_id, l.product_name, l.option_value, l.quantity, l.unit_price, l.line_total],
      );
    }

    return { orderId, referenceCode, total, lines };
  });
}
