import type { PublicCampaign } from '@/lib/campaigns';

/** Shop helpers shared by the server page and the client grid (this file must stay free of 'use client'). */

const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
export const shortDate = (ymd: string) => dateFmt.format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`));

export type ItemTone = 'live' | 'soon' | 'out' | 'low';

/** Status line for an item: what a buyer most needs to know at a glance. */
export function itemStatus(c: PublicCampaign): { text: string; tone: ItemTone } {
  const p = c.products[0];
  if (p.remaining === 0) return { text: 'Sold out', tone: 'out' };
  if (!c.is_open) return { text: `Opens ${shortDate(c.start_date)}`, tone: 'soon' };
  if (p.remaining != null && p.remaining <= 10) return { text: `Only ${p.remaining} left`, tone: 'low' };
  return { text: 'Taking orders', tone: 'live' };
}
