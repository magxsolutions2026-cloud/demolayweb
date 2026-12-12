import { redirect } from 'next/navigation';
import { ADMIN_BASE } from '@/components/admin/shell/nav';

/** The console opens on the Funds ledger (login and the logo land here). */
export default function AdminDashboardPage() {
  redirect(`${ADMIN_BASE}/funds`);
}
