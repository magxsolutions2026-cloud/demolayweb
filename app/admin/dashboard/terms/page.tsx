import type { Metadata } from 'next';
import { TermsSection } from '@/components/admin/sections/TermsSection';

export const metadata: Metadata = { title: 'Term reports · Admin console' };

export default function Page() {
  return <TermsSection />;
}
