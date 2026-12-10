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

export function registerTarget(c: {
  slug: string;
  name: string;
  early_bird_fee: number;
  early_bird_until: string | null;
  walk_in_fee: number;
  image_urls: string[];
  payment_methods: PaymentMethod[];
}): RegisterTarget {
  const early = !!c.early_bird_until && new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date()) <= c.early_bird_until;
  return {
    slug: c.slug,
    name: c.name,
    fee: early ? c.early_bird_fee : c.walk_in_fee,
    kindLabel: early ? 'Early bird' : 'Regular',
    imageUrl: c.image_urls[0] ?? null,
    paymentMethods: c.payment_methods,
  };
}
