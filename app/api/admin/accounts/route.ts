import { NextResponse } from 'next/server';
import { createAdminAccount, isAdminAccountError, listAdminAccounts } from '@/lib/adminAccounts';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';

export async function GET(request: Request) {
  await requireAdminSession(request);
  const admins = (await listAdminAccounts());
  return NextResponse.json({ admins });
}

export async function POST(request: Request) {
  const currentAdmin = await requireAdminSession(request);
  const denied = forbidStandard(currentAdmin);
  if (denied) return denied;

  try {
    const body = await request.json();
    const admin = await createAdminAccount(body);
    if (!admin) {
      return NextResponse.json({ error: 'Could not create administrator account.' }, { status: 500 });
    }
    await logActivity(request, currentAdmin, { action: 'create', entity: 'account', entityId: admin.id, summary: `Created admin account ${admin.name} (@${admin.username})` });
    return NextResponse.json({ success: true, admin: admin }, { status: 201 });
  } catch (error) {
    if (isAdminAccountError(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/admin/accounts] POST failed:', error);
    return NextResponse.json({ error: 'Could not create administrator account.' }, { status: 500 });
  }
}
