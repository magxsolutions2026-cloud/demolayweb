import { redirect } from 'next/navigation';
import { ADMIN_BASE } from '@/components/admin/shell/nav';

/** Old address of the Fundraisers page; keeps bookmarks working. */
export default function Page() {
  redirect(`${ADMIN_BASE}/fundraisers`);
}
