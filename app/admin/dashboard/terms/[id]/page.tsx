import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TermReportView } from '@/components/admin/sections/TermReportView';

export const metadata: Metadata = { title: 'Term report · Admin console' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <TermReportView id={id} />;
}
