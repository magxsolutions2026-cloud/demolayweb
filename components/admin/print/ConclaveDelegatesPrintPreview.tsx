'use client';

import { useAdminData } from '@/components/admin/AdminDataProvider';
import type { ConclaveItem, RegistrationItem } from '@/components/admin/conclaves/types';
import { buildConclaveDelegatesPdf } from './conclaveDelegatesPdf';
import { PrintPreview } from './PrintPreview';

/** Print preview of a conclave's delegate list (the registrations in the current tab). */
export function ConclaveDelegatesPrintPreview({
  conclave,
  registrations,
  onClose,
}: {
  conclave: ConclaveItem;
  registrations: RegistrationItem[];
  onClose: () => void;
}) {
  const { officers } = useAdminData();
  const holder = (position: string) => officers.find((o) => o.position.trim().toLowerCase() === position)?.name;
  const delegates = registrations.reduce((n, r) => n + r.delegates.length, 0);

  return (
    <PrintPreview
      title={`Delegates — ${conclave.name}`}
      subtitle={`A4 · ${registrations.length} ${registrations.length === 1 ? 'chapter' : 'chapters'} · ${delegates} delegates`}
      build={() => buildConclaveDelegatesPdf(conclave, registrations, { scribe: holder('scribe'), masterCouncilor: holder('master councilor') })}
      buildKey={registrations.map((r) => `${r.id}:${r.status}:${r.delegates.length}:${r.total_amount}`).join('|')}
      onClose={onClose}
    />
  );
}
