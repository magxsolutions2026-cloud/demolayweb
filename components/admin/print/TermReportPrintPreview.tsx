'use client';

import { sortOfficersByRank } from '@/lib/officerRank';
import { peso, type TermReportDto } from '@/components/admin/sections/termTypes';
import { PrintLetterhead, PrintPreview } from './PrintPreview';

function day(key: string) {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** Term report on the chapter letterhead, in the shared print preview. Shows the last saved version. */
export function TermReportPrintPreview({ report, unsaved, onClose }: { report: TermReportDto; unsaved: boolean; onClose: () => void }) {
  const f = report.finances;
  const officers = sortOfficersByRank(report.officers);
  const outstanding = officers.filter((o) => o.is_outstanding);
  const closed = report.status === 'closed';
  const turnover = closed ? report.turnover_amount ?? f.ending : f.ending;
  const signer = (position: string) => officers.find((o) => o.position.trim().toLowerCase() === position)?.name ?? '';
  const h2 = 'mt-8 border-b border-[#ccc] pb-1 text-[14px] font-bold uppercase text-[#730e1b]';

  return (
    <PrintPreview
      kicker="Term report · Print preview"
      title={report.title}
      onClose={onClose}
      pageMargin="16mm"
      controls={unsaved ? <span className="pp-note">Unsaved changes are not included. Save first to print them.</span> : null}
      footer={closed ? 'Closed term' : 'Term still open'}
    >
      <PrintLetterhead />

      <h1 className="mt-8 text-center text-[20px] font-bold uppercase tracking-wide">Term Report</h1>
      <p className="mt-1 text-center text-[14px]">
        {report.title} · {day(report.start_date)} – {day(report.end_date)}
      </p>

      <h2 className={h2}>I. Financial Summary</h2>
      <table className="mt-3 w-full text-[13px]">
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
      {closed && report.turnover_note ? <p className="mt-2 text-[13px] italic">Note: {report.turnover_note}</p> : null}

      <h2 className={h2}>II. Officers of the Term</h2>
      <table className="mt-3 w-full text-[13px]">
        <tbody>
          {officers.map((o, i) => (
            <tr key={o.id ?? i} className="border-b border-[#eee]">
              <td className="py-1.5 pr-4">{o.position}</td>
              <td className="py-1.5 font-semibold">
                {o.name}
                {o.is_outstanding ? <span className="ml-2 text-[#b08d1e]">★ Outstanding</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className={h2}>III. Outstanding Officers</h2>
      {outstanding.length ? (
        <ul className="mt-3 space-y-2 text-[13px]">
          {outstanding.map((o, i) => (
            <li key={o.id ?? i} className="pp-keep">
              <span className="font-semibold">{o.name}</span>, {o.position}
              {o.citation ? <span> — {o.citation}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[13px] italic">None recorded.</p>
      )}

      <h2 className={h2}>IV. Highlights and Accomplishments</h2>
      <p className="mt-3 whitespace-pre-wrap text-[13px] leading-relaxed">{report.highlights?.trim() || 'None recorded.'}</p>

      <section className="pp-keep mt-16 grid grid-cols-3 gap-8 text-center text-[13px]">
        <Signature name={signer('master councilor')} role="Master Councilor" />
        <Signature name={signer('treasurer')} role="Treasurer" />
        <Signature name="" role="Chapter Advisor" />
      </section>

      <p className="mt-12 text-center text-[11px] text-[#777]">Prepared {day(new Date().toISOString())} · Amounts from the chapter Funds ledger.</p>
    </PrintPreview>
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
