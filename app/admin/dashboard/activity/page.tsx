import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ActivitySection } from '@/components/admin/sections/ActivitySection';

export const metadata: Metadata = { title: 'Activity log · Admin console' };

export default function Page() {
  return (
    <Suspense>
      <ActivitySection />
    </Suspense>
  );
}
