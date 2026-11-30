'use client';

import { formatTermDates, type TermReportDto } from '@/components/admin/sections/termTypes';
import { PrintPreview } from './PrintPreview';
import { buildTermReportPdf } from './termReportPdf';

/** Term report print preview. Shows the last saved version of the report. */
export function TermReportPrintPreview({ report, unsaved, onClose }: { report: TermReportDto; unsaved: boolean; onClose: () => void }) {
  return (
    <PrintPreview
      title={`Term report — ${report.title}`}
      subtitle={`${formatTermDates(report.start_date, report.end_date)} · A4 · ${report.status === 'closed' ? 'Closed term' : 'Term still open'}`}
      build={() => buildTermReportPdf(report)}
      buildKey={JSON.stringify(report)}
      onClose={onClose}
      controls={unsaved ? <span className="pp-note">You have unsaved changes. Save the report to include them.</span> : null}
    />
  );
}
