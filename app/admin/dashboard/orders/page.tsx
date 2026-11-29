import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OrdersSection } from '@/components/admin/sections/OrdersSection';

export const metadata: Metadata = { title: 'Orders · Admin console' };

export default function Page() {
  return (
    <Suspense>
      <OrdersSection />
    </Suspense>
  );
}
