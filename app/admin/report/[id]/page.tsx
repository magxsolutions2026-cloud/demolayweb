import type { Metadata } from 'next';
import Image from 'next/image';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { getAdminAccountById } from '@/lib/adminAccounts';
import { readSessionAdminId } from '@/lib/adminSession';
import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/emailBrand';
import { sortOfficersByRank } from '@/lib/officerRank';
import { getTermReport } from '@/lib/termReport';
import PrintButton from './PrintButton';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Term report', robots: { index: false, follow: false } };

const peso = (n: number) => `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function day(key: string) {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Printable term report on the chapter letterhead (admins only). */
export default async function TermReportPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const adminId = readSessionAdminId((await cookies()).get('admin_session')?.value);
  const admin = adminId != null ? await getAdminAccountById(adminId) : null;
  if (!admin || admin.status !== 'Active') redirect('/admin');

  const id = Number((await params).id);
  const report = Number.isInteger(id) && id > 0 ? await getTermReport(id) : null;
  if (!report) notFound();

  const f = report.finances;
  const officers = sortOfficersByRank(report.officers);
  const outstanding = officers.filter((o) => o.is_outstanding);
  const closed = report.status === 'closed';
  const turnover = closed ? report.turnover_amount ?? f.ending : f.ending;
  const signer = (position: string) => officers.find((o) => o.position.trim().toLowerCase() === position)?.name ?? '';

  return (
    <div className="term-print fixed inset-0 z-50 overflow-auto bg-white text-[#111]">
      <style>{`
        @page { size: A4; margin: 16mm; }
        @media print {
          .print-hide { display: none !important; }
          .term-print { position: static !important; overflow: visible !important; }
        }
      `}</style>
      <PrintButton />

      <article className="mx-auto max-w-[800px] px-10 py-12 font-serif print:p-0">
        <header className="flex items-center justify-between gap-6 border-b-4 border-double border-[#730e1b] pb-5">
          <Image src="/icon-192.png" alt="" width={80} height={80} className="h-20 w-20" />
          <div className="text-center">
            <p className="text-2xl font-bold text-[#730e1b]">{BRAND_TITLE}</p>
            <p className="mt-1 text-sm italic text-[#333]">{BRAND_SPONSOR}</p>
          </div>
          <Image src="/isabela-masonic-lodge-60-logo.jpg" alt="" width={80} height={80} className="h-20 w-20 rounded-full object-cover" />
        </header>

        <h1 className="mt-8 text-center text-xl font-bold uppercase tracking-wide">Term Report</h1>
        <p className="mt-1 text-center text-base">
          {report.title} · {day(report.start_date)} – {day(report.end_date)}
        </p>

        <h2 className="mt-8 border-b border-[#ccc] pb-1 text-base font-bold uppercase">I. Financial Summary</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            <Row label="Fund received from the previous term" value={peso(f.opening)} />
            <Row label="Add: Income during the term" value={peso(f.income)} />
            {f.incomeBySource.map((r) => (
              <Row key={`in-${r.label}`} label={r.label} value={peso(r.total)} indent />
            ))}
            <Row label="Less: Expenses during the term" value={`(${peso(f.expenses)})`} />
            {f.expensesByCategory.map((r) => (
              <Row key={`out-${r.label}`} label={r.label} value={peso(r.total)} indent />
            ))}
            <Row label="Ending balance" value={peso(f.ending)} bold />
            <Row label={closed ? 'Fund turned over to the next term' : 'Fund to be turned over (term still open)'} value={peso(turnover)} bold />
          </tbody>
        </table>
        {closed && report.turnover_note ? <p className="mt-2 text-sm italic">Note: {report.turnover_note}</p> : null}

        <h2 className="mt-8 border-b border-[#ccc] pb-1 text-base font-bold uppercase">II. Officers of the Term</h2>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {officers.map((o) => (
              <tr key={o.id} className="border-b border-[#eee]">
                <td className="py-1.5 pr-4">{o.position}</td>
                <td className="py-1.5 font-semibold">
                  {o.name}
                  {o.is_outstanding ? <span className="ml-2 text-[#b08d1e]">★ Outstanding</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="mt-8 border-b border-[#ccc] pb-1 text-base font-bold uppercase">III. Outstanding Officers</h2>
        {outstanding.length ? (
          <ul className="mt-3 space-y-2 text-sm">
            {outstanding.map((o) => (
              <li key={o.id}>
                <span className="font-semibold">{o.name}</span>, {o.position}
                {o.citation ? <span> — {o.citation}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm italic">None recorded.</p>
        )}

        <h2 className="mt-8 border-b border-[#ccc] pb-1 text-base font-bold uppercase">IV. Highlights and Accomplishments</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{report.highlights?.trim() || 'None recorded.'}</p>

        <section className="mt-16 grid grid-cols-3 gap-8 text-center text-sm">
          <Signature name={signer('master councilor')} role="Master Councilor" />
          <Signature name={signer('treasurer')} role="Treasurer" />
          <Signature name="" role="Chapter Advisor" />
        </section>

        <p className="mt-12 text-center text-xs text-[#777]">Prepared {day(new Date().toISOString())} · Amounts from the chapter Funds ledger.</p>
      </article>
    </div>
  );
}

function Row({ label, value, indent, bold }: { label: string; value: string; indent?: boolean; bold?: boolean }) {
  return (
    <tr className={bold ? 'border-t border-[#999] font-bold' : ''}>
      <td className={`py-1 ${indent ? 'pl-6 text-[#555]' : ''}`}>{label}</td>
      <td className={`py-1 text-right tabular-nums ${indent ? 'text-[#555]' : ''}`}>{value}</td>
    </tr>
  );
}

function Signature({ name, role }: { name: string; role: string }) {
  return (
    <div>
      <p className="h-6 font-semibold">{name}</p>
      <p className="border-t border-black pt-1">{role}</p>
    </div>
  );
}
