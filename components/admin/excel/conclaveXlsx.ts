import { KIND_LABEL, LEVEL_LABEL, STATUS_LABEL, type ConclaveItem, type RegistrationItem } from '@/components/admin/conclaves/types';
import { newWorkbook, saveXlsx, XSheet } from './xlsxKit';

const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (v: string) =>
  new Date(`${v.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Conclave workbook: a Summary sheet (one row per chapter) and a Delegates sheet grouped by chapter. */
export async function exportConclaveXlsx(conclave: ConclaveItem, regs: RegistrationItem[]) {
  const wb = await newWorkbook();
  const dates = conclave.end_date !== conclave.start_date ? `${day(conclave.start_date)} – ${day(conclave.end_date)}` : day(conclave.start_date);
  const subtitle = [LEVEL_LABEL[conclave.level], conclave.venue, dates].filter(Boolean).join(' · ');
  const delegates = regs.reduce((n, r) => n + r.delegates.length, 0);
  const total = regs.reduce((n, r) => n + r.total_amount, 0);
  const paid = regs.filter((r) => r.status === 'paid').reduce((n, r) => n + r.total_amount, 0);

  // Summary: one row per chapter
  const sum = new XSheet(
    wb,
    'Summary',
    [
      { header: '#', type: 'int', width: 5 },
      { header: 'Chapter' },
      { header: 'Reference' },
      { header: 'Type' },
      { header: 'Status' },
      { header: 'Delegates', type: 'int' },
      { header: 'Amount', type: 'money' },
      { header: 'Contact person' },
      { header: 'Email' },
      { header: 'Phone' },
      { header: 'Payment ref' },
      { header: 'Paid on', type: 'date' },
    ],
    { title: `${conclave.name} — Registrations`, subtitle },
  );
  sum.header();
  regs.forEach((r, i) =>
    sum.row([i + 1, r.chapter_name, r.reference_code, KIND_LABEL[r.kind], STATUS_LABEL[r.status], r.delegates.length, r.total_amount, r.contact_name, r.email, r.phone, r.payment_ref, r.paid_at]),
  );
  sum.total(`Total · ${regs.length} ${regs.length === 1 ? 'chapter' : 'chapters'}`, { 5: delegates, 6: total }, { strong: true });
  sum.total('Paid', { 6: paid });
  sum.total('Unpaid', { 6: total - paid });
  sum.filter();
  sum.fit();

  // Delegates: grouped by chapter, with a subtotal under each
  const del = new XSheet(
    wb,
    'Delegates',
    [{ header: '#', type: 'int', width: 5 }, { header: 'Name' }, { header: 'Fee', type: 'money' }, { header: 'Checked in', width: 14 }],
    { title: `${conclave.name} — Delegates by chapter`, subtitle },
  );
  del.header();
  regs.forEach((r) => {
    del.band(`${r.chapter_name}   ·   ${r.reference_code} · ${KIND_LABEL[r.kind]} · ${STATUS_LABEL[r.status]} · ${peso(r.total_amount)}`);
    r.delegates.forEach((d, i) => del.row([i + 1, d.full_name, d.fee, d.checked_in_at ? 'Yes' : '']));
    del.total(`${r.delegates.length} ${r.delegates.length === 1 ? 'delegate' : 'delegates'}`, { 2: r.delegates.reduce((n, d) => n + d.fee, 0) });
    del.blank();
  });
  del.total(`Grand total · ${delegates} delegates`, { 2: total }, { strong: true });
  del.fit();
  del.ws.getColumn(2).width = Math.max(del.ws.getColumn(2).width ?? 0, 34);

  await saveXlsx(wb, `${conclave.slug}-delegates`);
}
