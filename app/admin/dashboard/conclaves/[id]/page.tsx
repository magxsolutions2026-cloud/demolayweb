import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ConclaveDetail } from '@/components/admin/conclaves/ConclaveDetail';

export const metadata: Metadata = { title: 'Conclave · Admin console' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return (
    <Suspense>
      <ConclaveDetail id={id} />
    </Suspense>
  );
}
