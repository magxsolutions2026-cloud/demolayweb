import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireAdmin, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';
import { loadAdminCampaigns, parseCampaignBody, saveCampaign } from '@/lib/campaignAdmin';
import { withTransaction } from '@/lib/db';
import { logFundActivity } from '@/lib/fundActivityLog';

export async function GET(request: Request) {
  await requireAdmin(request);
  return NextResponse.json({ campaigns: await loadAdminCampaigns() });
}

export async function POST(request: Request) {
  const admin = await requireAdminSession(request);
  const input = parseCampaignBody(await request.json());
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });

  const id = await withTransaction((tx) => saveCampaign(tx, input));
  await logFundActivity('campaign', `Created ${input.campaignType === 'sale' ? 'product sale' : 'donation fundraiser'}: ${input.name}`);
  await logActivity(request, admin, { action: 'create', entity: 'drive', entityId: id, summary: `Created ${input.campaignType === 'sale' ? 'product sale' : 'donation fundraiser'}: ${input.name}` });
  revalidatePath('/');
  return NextResponse.json({ ok: true, id });
}
