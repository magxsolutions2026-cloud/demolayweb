import type { AdminAccountRole, AdminAccountStatus } from '@/lib/adminAccountConfig';

export type EventCategory = 'important' | 'formal' | 'activity';

export interface EventItem {
  id: number;
  title: string;
  event_date: string;
  event_time: string;
  location: string;
  description: string;
  category?: string;
}

export interface OfficerItem {
  id: number;
  name: string;
  position: string;
  photo_url: string;
  photo_pos_x?: number;
  photo_pos_y?: number;
  photo_zoom?: number;
}

export interface NewsItem {
  id: number;
  title: string;
  slug: string;
  summary?: string;
  content?: string;
  image_urls?: string[];
  is_published: number;
  published_at?: string;
}

export interface PetitionerItem {
  id: number;
  name: string;
  age: number;
  email: string;
  phone: string;
  address: string;
  school: string;
  reason: string;
  status: string;
  /** Year they received the DeMolay Degree; set when marked as Sir Knight. */
  degree_year?: number | null;
  /** From DB `submitted_at` */
  submitted_at?: string;
}

export type OrderStatus = 'pending' | 'paid' | 'ready' | 'claimed' | 'cancelled';

export interface OrderLineItem {
  id: number;
  product_id: number;
  product_name: string;
  option_label: string | null;
  option_value: string | null;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface CampaignOrderItem {
  id: number;
  campaign_id: number;
  campaign_name: string;
  campaign_slug: string | null;
  reference_code: string | null;
  status: OrderStatus;
  brother_name: string;
  buyer_chapter: string | null;
  has_id_photo?: boolean;
  /** Signed link to the buyer's DeMolay ID photo (expires after an hour). */
  id_photo_url?: string | null;
  email: string;
  phone: string | null;
  total_amount: number;
  notes: string | null;
  admin_note: string | null;
  created_at: string;
  paid_at: string | null;
  ready_at?: string | null;
  claimed_at: string | null;
  payment_ref?: string | null;
  payment_submitted_at?: string | null;
  has_payment_proof?: boolean;
  /** Signed link to the buyer's receipt screenshot (expires after an hour). */
  payment_proof_url?: string | null;
  items: OrderLineItem[];
}

export interface CampaignProductItem {
  id: number;
  campaign_id: number;
  name: string;
  description: string | null;
  price: number;
  image_urls: string[];
  option_label: string | null;
  options: string[];
  stock_limit: number | null;
  sold: number;
  remaining: number | null;
  sort_order: number;
  is_active: boolean;
}

export interface PaymentMethodItem {
  label: string;
  account_name: string | null;
  account_number: string | null;
  qr_url: string | null;
}

export interface CampaignItem {
  id: number;
  name: string;
  slug: string | null;
  goal_amount: number;
  start_date: string;
  end_date: string;
  status: 'draft' | 'active' | 'completed';
  campaign_type: 'general' | 'sale';
  summary: string | null;
  description: string | null;
  image_urls: string[];
  payment_methods: PaymentMethodItem[];
  raised: number;
  order_count: number;
  pending_count: number;
  items_sold: number;
  products: CampaignProductItem[];
}

export interface AdminUserItem {
  id: number;
  username: string;
  name: string;
  email: string;
  role: AdminAccountRole;
  status: AdminAccountStatus;
  created_at: string;
  updated_at?: string | null;
}

export interface LandingData {
  hero?: { title?: string; subtitle?: string; cta?: string; /** Public URL, e.g. /uploads/… */ logo_url?: string };
  about?: { text?: string };
}
