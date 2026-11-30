import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { jetbrainsMono, orbitron } from '@/app/fonts';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminDataProvider } from '@/components/admin/AdminDataProvider';
import { AdminShell } from '@/components/admin/shell/AdminShell';
import { ToastProvider } from '@/components/admin/ToastContext';
import { getAdminAccountById } from '@/lib/adminAccounts';
import { readSessionAdminId } from '@/lib/adminSession';

import '../admin-theme.css';

/** Admin styles use `--font-display` for headings; point it at the shared Orbitron font. */
const fontVars = { '--font-display': 'var(--font-orbitron)' } as CSSProperties;

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin console · T. De Leon Chapter No. 47',
  robots: { index: false, follow: false },
};

export default async function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const adminId = readSessionAdminId(cookieStore.get('admin_session')?.value);
  if (adminId == null) redirect('/admin');

  const admin = await getAdminAccountById(adminId);
  if (!admin || admin.status !== 'Active') redirect('/admin');

  return (
    <div className={`${orbitron.variable} ${jetbrainsMono.variable}`} style={fontVars}>
      <ToastProvider>
        <AdminDataProvider username={admin.name || admin.username} currentAdminId={admin.id} role={admin.role}>
          <AdminShell>{children}</AdminShell>
        </AdminDataProvider>
      </ToastProvider>
    </div>
  );
}
