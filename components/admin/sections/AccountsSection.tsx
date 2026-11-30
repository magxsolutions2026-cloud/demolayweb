'use client';

import { AdminAccountsWorkspace } from '@/components/admin/AdminAccountsWorkspace';
import { useAdminData } from '@/components/admin/AdminDataProvider';

export function AccountsSection() {
  const { admins, currentAdminId, canDelete, fetchAll, refreshing } = useAdminData();
  return (
    <AdminAccountsWorkspace
      admins={admins}
      currentAdminId={currentAdminId}
      canManage={canDelete}
      onRefresh={() => fetchAll({ silent: true })}
      loading={refreshing}
    />
  );
}
