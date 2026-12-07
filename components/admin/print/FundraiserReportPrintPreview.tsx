'use client';

import { useAdminData } from '@/components/admin/AdminDataProvider';
import type { CampaignItem } from '@/components/admin/types';
import { formatCurrency } from '@/lib/formatCurrency';
import { buildFundraiserReportPdf, type FundraiserReportData } from './fundraiserReportPdf';
import { PrintPreview } from './PrintPreview';

async function fetchReport(id: number): Promise<FundraiserReportData> {
  const res = await fetch(`/api/admin/funds/campaigns/${id}`, { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.campaign) throw new Error(data?.error || 'Could not load this fundraiser.');
  return data as FundraiserReportData;
}

/** Print preview of one fundraiser's income, expenses and profit. */
export function FundraiserReportPrintPreview({ campaign, onClose }: { campaign: CampaignItem; onClose: () => void }) {
  const { officers } = useAdminData();
  const holder = (position: string) => officers.find((o) => o.position.trim().toLowerCase() === position)?.name;
  const profit = campaign.raised - campaign.expenses;

  return (
    <PrintPreview
      title={`Fundraiser report — ${campaign.name}`}
      subtitle={`A4 · ${profit >= 0 ? 'Profit' : 'Loss'} ${formatCurrency(Math.abs(profit))}`}
      build={async () =>
        buildFundraiserReportPdf(await fetchReport(campaign.id), {
          treasurer: holder('treasurer'),
          masterCouncilor: holder('master councilor'),
        })
      }
      buildKey={`${campaign.id}|${campaign.raised}|${campaign.expenses}`}
      onClose={onClose}
    />
  );
}
