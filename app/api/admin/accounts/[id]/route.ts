import { NextResponse } from 'next/server';
import { deleteAdminAccount, getAdminAccountById, isAdminAccountError, updateAdminAccount } from '@/lib/adminAccounts';
import { forbidStandard, requireAdminSession } from '@/lib/auth';
import { logActivity } from '@/lib/activityLog';

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const currentAdmin = await requireAdminSession(request);

  const { id } = await context.params;
  const recordId = Number(id);
  if (!Number.isFinite(recordId) || recordId <= 0) {
    return NextResponse.json({ error: 'Invalid administrator ID.' }, { status: 400 });
  }

  // Standard users may only edit their own profile, and cannot change their own role or status.
  const isStandard = currentAdmin.role === 'Standard';
  if (isStandard && recordId !== currentAdmin.id) {
    const denied = forbidStandard(currentAdmin);
    if (denied) return denied;
  }

  try {
    const body = await request.json();
    if (isStandard) {
      body.role = 'Standard';
      body.status = 'Active';
    }
    const before = await getAdminAccountById(recordId);
    const admin = await updateAdminAccount(recordId, body, currentAdmin.id);
    if (!admin) {
      return NextResponse.json({ error: 'Administrator account not found.' }, { status: 404 });
    }
    const statusChanged = before && before.status !== admin.status;
    await logActivity(request, currentAdmin, {
      action: statusChanged ? 'status' : 'update',
      entity: 'account',
      entityId: admin.id,
      summary: statusChanged
        ? `${admin.status === 'Active' ? 'Activated' : 'Deactivated'} admin account ${admin.name} (@${admin.username})`
        : before && before.role !== admin.role
          ? `Changed the role of ${admin.name} (@${admin.username}) to ${admin.role}`
          : `Edited admin account ${admin.name} (@${admin.username})`,
    });
    return NextResponse.json({ success: true, admin: admin });
  } catch (error) {
    if (isAdminAccountError(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/admin/accounts/[id]] PUT failed:', error);
    return NextResponse.json({ error: 'Could not update administrator account.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const currentAdmin = await requireAdminSession(request);
  const denied = forbidStandard(currentAdmin);
  if (denied) return denied;

  const { id } = await context.params;
  const recordId = Number(id);
  if (!Number.isFinite(recordId) || recordId <= 0) {
    return NextResponse.json({ error: 'Invalid administrator ID.' }, { status: 400 });
  }

  try {
    const doomed = await getAdminAccountById(recordId);
    await deleteAdminAccount(recordId, currentAdmin.id);
    await logActivity(request, currentAdmin, { action: 'delete', entity: 'account', entityId: recordId, summary: `Deleted admin account ${doomed ? `${doomed.name} (@${doomed.username})` : `#${recordId}`}` });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (isAdminAccountError(error)) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error('[api/admin/accounts/[id]] DELETE failed:', error);
    return NextResponse.json({ error: 'Could not delete administrator account.' }, { status: 500 });
  }
}
