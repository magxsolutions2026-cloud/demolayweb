type PaymentMethod = { label: string; account_name: string | null; account_number: string | null; qr_url: string | null };

/** What the public Register now popup needs; plain data so server pages can pass it to the client. */
export type RegisterTarget = {
  slug: string;
  name: string;
  fee: number;
  kindLabel: string;
  imageUrl: string | null;
  paymentMethods: PaymentMethod[];
};

type Rates = { early_bird_fee: number; early_bird_until: string | null; walk_in_fee: number };

const manilaToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

/**
 * Online sign-up is the early bird: it always charges the early bird fee. Walk-in is for those who
 * register and pay at the venue. A conclave with no early bird set charges its regular fee online.
 */
export function onlineRate(c: Rates): { kind: 'early_bird' | 'walk_in'; fee: number; label: string } {
  const hasEarlyBird = Boolean(c.early_bird_until) || c.early_bird_fee > 0;
  return hasEarlyBird ? { kind: 'early_bird', fee: c.early_bird_fee, label: 'Early bird' } : { kind: 'walk_in', fee: c.walk_in_fee, label: 'Regular' };
}

/** The early bird date is the last day to sign up online; after it, only walk-in at the venue remains. */
export function onlineDeadlinePassed(c: { early_bird_until: string | null }, today = manilaToday()): boolean {
  return Boolean(c.early_bird_until) && today > (c.early_bird_until as string);
}

export function registerTarget(c: {
  slug: string;
  name: string;
  early_bird_fee: number;
  early_bird_until: string | null;
  walk_in_fee: number;
  image_urls: string[];
  payment_methods: PaymentMethod[];
}): RegisterTarget {
  const rate = onlineRate(c);
  return {
    slug: c.slug,
    name: c.name,
    fee: rate.fee,
    kindLabel: rate.label,
    imageUrl: c.image_urls[0] ?? null,
    paymentMethods: c.payment_methods,
  };
}
