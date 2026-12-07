'use client';

import {
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Plus,
  Search,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { CommandPalette } from './CommandPalette';
import { LiveClock, LiveDate } from './LiveClock';
import { ADMIN_BASE, ADMIN_NAV, ALL_NAV_ITEMS, isNavActive, type BadgeKey } from './nav';
import { NotificationBell } from './NotificationBell';

const COLLAPSE_KEY = 'demolay-admin-rail';
const COLLAPSE_EVENT = 'demolay-admin-rail-change';

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener(COLLAPSE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeCollapsed(next: boolean) {
  try {
    localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
  } catch {
    // Storage unavailable; the choice lasts until the next reload.
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

const QUICK_ADD = [
  { href: `${ADMIN_BASE}/events?new=1`, label: 'Event', icon: CalendarPlus },
  { href: `${ADMIN_BASE}/officers?new=1`, label: 'Officer', icon: UserPlus },
];

/** Closes a popover when clicking outside its wrapper. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
  return { open, setOpen, ref };
}

function ShellSkeleton() {
  return (
    <div className="animate-pulse space-y-5" aria-label="Loading dashboard">
      <div className="h-16 w-1/2 rounded-2xl bg-white/[0.04]" />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-32 rounded-[20px] bg-white/[0.04]" />
        ))}
      </div>
      <div className="h-80 rounded-[20px] bg-white/[0.04]" />
    </div>
  );
}

/** Signed-in console: slim icon rail, a top bar, and one rounded workspace panel. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const data = useAdminData();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const quick = usePopover();
  const account = usePopover();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  // Navigating closes the mobile drawer and the quick-add menu.
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    quick.setOpen(false);
    account.setOpen(false);
  }

  const toggleCollapsed = useCallback(() => writeCollapsed(!readCollapsed()), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCollapsed();
      } else if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === 'Escape') {
        setMobileOpen(false);
        quick.setOpen(false);
        account.setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setOpen setters are stable
  }, [toggleCollapsed]);

  const closePalette = useCallback(() => setPaletteOpen(false), []);

  const badges: Record<BadgeKey, number> = {
    petitions: data.notifications.unreadPetitions,
    orders: data.notifications.pendingOrders,
  };
  const current = ALL_NAV_ITEMS.find((item) => isNavActive(item.href, pathname));
  const chapterName = data.landing.hero?.title?.trim() || 'T. De Leon Chapter No. 47';
  const logo = data.landing.hero?.logo_url?.trim() || '/logo.png';
  const initial = data.username.trim().charAt(0).toUpperCase() || 'A';

  let body: React.ReactNode = children;
  if (data.booting) body = <ShellSkeleton />;
  else if (data.loadError && data.events.length === 0 && data.petitioners.length === 0) {
    body = (
      <div className="grid place-items-center gap-5 py-16">
        <AdminEmptyState title="Could not load the dashboard" description={data.loadError} />
        <button type="button" className="cs-btn cs-btn-primary" onClick={() => void data.fetchAll({ boot: true })}>
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={`cs-app${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-menu-open' : ''}`}>
      {mobileOpen ? (
        <button type="button" className="cs-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />
      ) : null}

      <aside className="cs-sidebar" aria-label="Admin navigation">
        <Link href={ADMIN_BASE} className="cs-brand" data-label="Dashboard">
          <span className="cs-seal">
            {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded logo URL from storage */}
            <img src={logo} alt="" />
          </span>
          <span className="cs-brand-text">
            <strong>
              DeMolay <b>No. 47</b>
            </strong>
            <em>Admin console</em>
          </span>
        </Link>

        <nav className="cs-nav">
          {ADMIN_NAV.map((group) => (
            <div key={group.title} className="cs-nav-group">
              <p>{group.title}</p>
              {group.items.map((item) => {
                const active = isNavActive(item.href, pathname);
                const count = item.badge ? badges[item.badge] : 0;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`cs-nav-link${active ? ' is-active' : ''}`}
                    aria-current={active ? 'page' : undefined}
                    data-label={item.label}
                  >
                    <Icon />
                    <span>{item.label}</span>
                    {count > 0 ? <b className="cs-nav-badge">{count > 99 ? '99+' : count}</b> : null}
                    {active ? (
                      // Rail edge bulging out around the current page, with smooth curves into the straight edge.
                      <svg className="cs-bulge" viewBox="-2 0 16 128" aria-hidden>
                        <path className="cs-bulge-fill" d="M-2,0 L0,0 C0,30 13,32 13,64 C13,96 0,98 0,128 L-2,128 Z" />
                        <path className="cs-bulge-edge" d="M0,0 C0,30 13,32 13,64 C13,96 0,98 0,128" />
                      </svg>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="cs-sidebar-foot">
          <button
            type="button"
            className="cs-rail-toggle"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={!collapsed}
            data-label={`${collapsed ? 'Expand' : 'Collapse'} (Ctrl+B)`}
          >
            {collapsed ? <ChevronRight /> : <ChevronLeft />}
          </button>
        </div>
      </aside>

      <div className="cs-work">
        <header className="cs-strip">
          <button type="button" className="cs-icon-btn cs-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu />
          </button>
          <div className="cs-titlebar" title={chapterName}>
            <strong>{current?.label ?? 'Console'}</strong>
          </div>
          <button type="button" className="cs-search" onClick={() => setPaletteOpen(true)} aria-label="Search (Ctrl+K)">
            <Search className="h-4 w-4 shrink-0" />
            <span>Search pages, actions, members…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className="cs-strip-right">
            <span className="cs-digital">
              <i className="cs-live-dot" aria-hidden />
              <LiveClock />
              <LiveDate />
            </span>
            <NotificationBell />
            <div className="relative" ref={quick.ref}>
              <button
                type="button"
                className="cs-round-cta"
                aria-label="Quick add"
                title="Quick add"
                aria-expanded={quick.open}
                aria-haspopup="menu"
                onClick={() => quick.setOpen((v) => !v)}
              >
                <Plus />
              </button>
              {quick.open ? (
                <div className="cs-cta-menu cs-menu-right" role="menu">
                  {QUICK_ADD.map(({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} role="menuitem">
                      <Icon />
                      {label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="relative" ref={account.ref}>
              <button
                type="button"
                className="cs-avatar cs-avatar-btn"
                aria-label="Account"
                aria-expanded={account.open}
                aria-haspopup="menu"
                onClick={() => account.setOpen((v) => !v)}
              >
                {initial}
              </button>
              {account.open ? (
                <div className="cs-cta-menu cs-menu-right" role="menu">
                  <p className="cs-menu-head">
                    <strong>{data.username}</strong>
                    <em>Administrator</em>
                  </p>
                  <a href="/" target="_blank" rel="noreferrer" role="menuitem">
                    <ExternalLink />
                    Public site
                  </a>
                  <form action="/api/admin/logout" method="POST">
                    <button type="submit" role="menuitem">
                      <LogOut />
                      Log out
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main id="main-content" className="cs-work-body">
          {body}
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
