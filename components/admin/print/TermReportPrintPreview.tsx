'use client';

import { useState } from 'react';
import { formatTermDates, type TermLedgerDto, type TermReportDto } from '@/components/admin/sections/termTypes';
import { PrintPreview } from './PrintPreview';
import { buildTermReportPdf } from './termReportPdf';

type Version = 'summary' | 'detailed';

/** Itemized ledger rows of the term, fetched only for the detailed version. */
async function fetchLedger(id: number): Promise<TermLedgerDto> {
  const res = await fetch(`/api/admin/terms/${id}?detail=1`, { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ledger) throw new Error(data?.error || 'Could not load the ledger for this term.');
  return data.ledger;
}

/** Term report print preview: Summary (the signed turnover report) or Detailed (plus itemized annexes). Shows the last saved version. */
export function TermReportPrintPreview({ report, unsaved, onClose }: { report: TermReportDto; unsaved: boolean; onClose: () => void }) {
  const [version, setVersion] = useState<Version>('summary');
  const detailed = version === 'detailed';

  return (
    <PrintPreview
      title={`Term report — ${report.title}`}
      subtitle={`${detailed ? 'Detailed' : 'Summary'} · ${formatTermDates(report.start_date, report.end_date)} · A4 · ${report.status === 'closed' ? 'Closed term' : 'Term still open'}`}
      build={async () => buildTermReportPdf(report, detailed ? { ledger: await fetchLedger(report.id) } : {})}
      buildKey={`${version}|${JSON.stringify(report)}`}
      onClose={onClose}
      controls={
        <>
          <select className="pp-select" aria-label="Report version" value={version} onChange={(e) => setVersion(e.target.value as Version)}>
            <option value="summary">Summary</option>
            <option value="detailed">Detailed (with itemized annexes)</option>
          </select>
          <span className="pp-note">
            {detailed ? 'Adds every fund source, fundraiser drive and disbursement in the term.' : 'Totals, officers, highlights and signatures.'}
          </span>
          {unsaved ? <span className="pp-note !text-amber-300">Unsaved changes are not included. Save the report first.</span> : null}
        </>
      }
    />
  );
}
