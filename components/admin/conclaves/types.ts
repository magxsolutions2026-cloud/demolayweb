import type { PaymentMethodItem } from '@/components/admin/types';

export type ConclaveLevel = 'national' | 'luzon_jurisdictional' | 'region_ii';
export type RegistrationKind = 'early_bird' | 'walk_in';
export type RegistrationStatus = 'pending' | 'paid' | 'cancelled';
export type DelegateRole = 'delegate' | 'advisor' | 'observer' | 'other';

export const LEVEL_LABEL: Record<ConclaveLevel, string> = {
  national: 'National Conclave',
  luzon_jurisdictional: 'Luzon Jurisdictional Conclave',
  region_ii: 'Region II Conclave',
};
export const KIND_LABEL: Record<RegistrationKind, string> = { early_bird: 'Early bird', walk_in: 'Walk-in' };
export const STATUS_LABEL: Record<RegistrationStatus, string> = { pending: 'Unpaid', paid: 'Paid', cancelled: 'Cancelled' };
export const ROLE_LABEL: Record<DelegateRole, string> = { delegate: 'Delegate', advisor: 'Advisor', observer: 'Observer', other: 'Other' };
/** What to print for a delegate's role: the typed label for "other". */
export const roleText = (d: { role: DelegateRole; role_other?: string | null }) => (d.role === 'other' ? d.role_other || 'Other' : ROLE_LABEL[d.role]);

export type ConclaveItem = {
  id: number;
  name: string;
  slug: string;
  level: ConclaveLevel;
  venue: string | null;
  start_date: string;
  end_date: string;
  early_bird_fee: number;
  early_bird_until: string | null;
  walk_in_fee: number;
  registration_open: boolean;
  payment_methods: PaymentMethodItem[];
  notes: string | null;
  event_id: number | null;
  image_urls: string[];
  chapters: number;
  delegates: number;
  pending: number;
  expected: number;
  collected: number;
};

export type DelegateItem = {
  id: number;
  full_name: string;
  role: DelegateRole;
  role_other: string | null;
  email: string | null;
  fee: number;
  checked_in_at: string | null;
};

export type RegistrationItem = {
  id: number;
  reference_code: string;
  chapter_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  kind: RegistrationKind;
  status: RegistrationStatus;
  total_amount: number;
  payment_ref: string | null;
  payment_submitted_at: string | null;
  payment_proof_url: string | null;
  paid_at: string | null;
  admin_note: string | null;
  created_at: string;
  delegates: DelegateItem[];
};

export const fmtDay = (ymd: string | null | undefined) =>
  ymd ? new Date(`${ymd.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
