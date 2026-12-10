import {
  CalendarDays,
  History,
  Landmark,
  LayoutDashboard,
  ReceiptText,
  ScrollText,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  UserRoundCog,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const ADMIN_BASE = '/admin/dashboard';

export type BadgeKey = 'petitions' | 'orders' | 'conclaves';

export type ConsoleNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: BadgeKey;
  /** Other pages that count as this item (highlight it in the sidebar). */
  alsoActive?: string[];
};

export type ConsoleNavGroup = { title: string; items: ConsoleNavItem[] };

export const ADMIN_NAV: ConsoleNavGroup[] = [
  { title: 'Overview', items: [{ href: ADMIN_BASE, label: 'Dashboard', icon: LayoutDashboard }] },
  {
    title: 'Chapter',
    items: [
      { href: `${ADMIN_BASE}/members`, label: 'Members', icon: ShieldCheck, badge: 'petitions' },
      { href: `${ADMIN_BASE}/officers`, label: 'Officers', icon: UsersRound },
      { href: `${ADMIN_BASE}/events`, label: 'Events', icon: CalendarDays },
      { href: `${ADMIN_BASE}/terms`, label: 'Term reports', icon: ScrollText },
    ],
  },
  {
    title: 'Finance',
    items: [
      // Orders are reached from each fundraiser row, so the unpaid badge lives on Fundraisers.
      {
        href: `${ADMIN_BASE}/fundraisers`,
        label: 'Fundraisers',
        icon: ShoppingBag,
        badge: 'orders',
        alsoActive: [`${ADMIN_BASE}/orders`],
      },
      { href: `${ADMIN_BASE}/conclaves`, label: 'Conclaves', icon: Landmark, badge: 'conclaves' },
      { href: `${ADMIN_BASE}/funds`, label: 'Funds ledger', icon: Wallet },
    ],
  },
  {
    title: 'System',
    items: [
      { href: `${ADMIN_BASE}/accounts`, label: 'Accounts', icon: UserRoundCog },
      { href: `${ADMIN_BASE}/activity`, label: 'Activity log', icon: History },
      { href: `${ADMIN_BASE}/settings`, label: 'Settings', icon: Settings2 },
    ],
  },
];

/** Pages without their own sidebar link; still named in the top bar and found by Ctrl+K search. */
const HIDDEN_NAV_ITEMS: (ConsoleNavItem & { group: string })[] = [
  { href: `${ADMIN_BASE}/orders`, label: 'Orders', icon: ReceiptText, group: 'Finance' },
];

export const ALL_NAV_ITEMS = [
  ...ADMIN_NAV.flatMap((group) => group.items.map((item) => ({ ...item, group: group.title }))),
  ...HIDDEN_NAV_ITEMS,
];

/** Sidebar highlight: the item's own page or any page listed in `alsoActive`. */
export function isNavItemActive(item: ConsoleNavItem, pathname: string) {
  return isNavActive(item.href, pathname) || (item.alsoActive ?? []).some((href) => isNavActive(href, pathname));
}

export function isNavActive(href: string, pathname: string) {
  return href === ADMIN_BASE ? pathname === ADMIN_BASE : pathname === href || pathname.startsWith(`${href}/`);
}
