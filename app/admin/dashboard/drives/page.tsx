import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DrivesSection } from '@/components/admin/sections/DrivesSection';

export const metadata: Metadata = { title: 'Drives · Admin console' };

export default function Page() {
  return (
    <Suspense>
      <DrivesSection />
    </Suspense>
  );
}
