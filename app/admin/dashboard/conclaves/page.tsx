import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ConclavesSection } from '@/components/admin/conclaves/ConclavesSection';

export const metadata: Metadata = { title: 'Conclaves · Admin console' };

export default function Page() {
  return (
    <Suspense>
      <ConclavesSection />
    </Suspense>
  );
}
