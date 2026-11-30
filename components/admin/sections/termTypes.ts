/** Client-side shapes of the /api/admin/terms responses (see lib/termReport.ts). */

export type TermFinancesDto = {
  opening: number;
  fundSources: number;
  orders: number;
  income: number;
  expenses: number;
  ending: number;
  incomeBySource: { label: string; total: number }[];
  expensesByCategory: { label: string; total: number }[];
};

export type TermBaseDto = {
  id: number;
  title: string;
  start_date: string;
  end_date: string;
  opening_balance: number;
  turnover_amount: number | null;
  turnover_note: string | null;
  highlights: string | null;
  status: 'open' | 'closed';
  closed_at: string | null;
  finances: TermFinancesDto;
};

export type TermSummaryDto = TermBaseDto & { officerCount: number; outstandingCount: number; masterCouncilor: string | null;
  officerNames: string[];
};

export type TermOfficerDto = {
  id?: number;
  name: string;
  position: string;
  photo_url: string | null;
  is_outstanding: boolean;
  citation: string | null;
};

export type TermReportDto = TermBaseDto & { officers: TermOfficerDto[] };

/** Itemized ledger rows of a term (GET /api/admin/terms/[id]?detail=1), for the detailed report. */
export type TermLedgerDto = {
  sources: { id: number; title: string; amount: number; source_type: string; source_specify: string | null; source_date: string }[];
  orders: { drive: string; count: number; amount: number }[];
  disbursements: { id: number; title: string; amount: number; category: string; purpose: string | null; disbursement_date: string }[];
};

export const peso = (n: number) =>
  `₱${Number(n || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function formatDay(key: string) {
  const [y, m, d] = key.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function formatTermDates(start: string, end: string) {
  return `${formatDay(start)} – ${formatDay(end)}`;
}
