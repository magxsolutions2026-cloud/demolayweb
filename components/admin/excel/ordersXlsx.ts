import { itemsSummary, ORDER_STATUS_TEXT, pickupSummary } from '@/components/admin/funds/orderExports';
import { slug } from '@/components/admin/print/pdfKit';
import type { CampaignOrderItem } from '@/components/admin/types';
import { newWorkbook, saveXlsx, XSheet } from './xlsxKit';

/** Fundraiser orders workbook: every order on one sheet, and item totals for packing on another. */
export async function exportOrdersXlsx(orders: CampaignOrderItem[], title: string) {
  const wb = await newWorkbook();
  const active = orders.filter((o) => o.status !== 'cancelled');
  const multi = new Set(orders.map((o) => o.campaign_name)).size > 1;
  // One product on the sheet: the title already names it, so the column shows just the choice (e.g. Size "S × 1").
  const lines = orders.flatMap((o) => o.items);
  const oneItem = lines.length > 0 && lines.every((it) => it.product_name === lines[0].product_name);
  const itemsHead = oneItem ? lines.find((it) => it.option_label)?.option_label?.trim() || 'Qty' : 'Items';
  const itemsText = (o: CampaignOrderItem) =>
    oneItem ? o.items.map((it) => (it.option_value ? `${it.option_value} × ${it.quantity}` : `× ${it.quantity}`)).join(', ') : itemsSummary(o);
  const subtitle = `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} · totals leave out cancelled orders · exported ${new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })}`;

  const sheet = new XSheet(
    wb,
    'Orders',
    [
      { header: 'Reference' },
      { header: 'Status' },
      { header: 'Name' },
      { header: 'Chapter' },
      { header: 'Email' },
      { header: 'Phone' },
      ...(multi ? [{ header: 'Fundraiser' }] : []),
      { header: itemsHead, width: oneItem ? 16 : 44 },
      { header: 'Total', type: 'money' },
      { header: 'Payment ref' },
      { header: 'Ordered', type: 'date' },
      { header: 'Paid', type: 'date' },
      { header: 'Claimed', type: 'date' },
      { header: 'Notes', width: 30 },
    ],
    { title, subtitle },
  );
  sheet.header();
  orders.forEach((o) =>
    sheet.row([
      o.reference_code,
      ORDER_STATUS_TEXT[o.status],
      o.brother_name,
      o.buyer_chapter,
      o.email,
      o.phone,
      ...(multi ? [o.campaign_name] : []),
      itemsText(o),
      o.total_amount,
      o.payment_ref,
      o.created_at,
      o.paid_at,
      o.claimed_at,
      o.notes,
    ]),
  );
  sheet.total(`Total · ${active.length} ${active.length === 1 ? 'order' : 'orders'}`, { [multi ? 8 : 7]: active.reduce((n, o) => n + o.total_amount, 0) }, { strong: true });
  sheet.filter();
  sheet.fit();

  const items = pickupSummary(orders);
  if (items.length) {
    const pick = new XSheet(
      wb,
      'Items to prepare',
      [...(oneItem ? [] : [{ header: 'Item' }]), { header: oneItem && itemsHead !== 'Qty' ? itemsHead : 'Choice' }, { header: 'Qty', type: 'int' }, { header: 'Amount', type: 'money' }],
      { title: `${title} — Items to prepare`, subtitle: 'Cancelled orders left out' },
    );
    pick.header();
    items.forEach((r) => pick.row([...(oneItem ? [] : [r.product]), r.option, r.quantity, r.amount]));
    const q = oneItem ? 1 : 2;
    pick.total('Total', { [q]: items.reduce((n, r) => n + r.quantity, 0), [q + 1]: items.reduce((n, r) => n + r.amount, 0) }, { strong: true });
    pick.fit();
  }

  await saveXlsx(wb, slug(title, 'orders'));
}
