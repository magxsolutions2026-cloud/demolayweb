'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notificationEventTimeOrMin, useAdminNotifLastRead } from '@/lib/adminNotifLastRead';
import { useAdminToast } from '@/components/admin/ToastContext';
import { isFullAdmin, type AdminAccountRole } from '@/lib/adminAccountConfig';
import { shrinkImage } from '@/lib/shrinkImage';
import type {
  AdminUserItem,
  CampaignOrderItem,
  OrderStatus,
  EventItem,
  LandingData,
  NewsItem,
  OfficerItem,
  PetitionerItem,
} from '@/components/admin/types';

export type PetitionerStatus = 'Pending' | 'Approved' | 'Initiated';
export type DeletableKind = 'event' | 'officer' | 'news';

export type PetitionerNotifPreview = { id: number; name: string; submittedAt: string; read: boolean };
export type OrderNotifPreview = {
  id: number;
  brotherName: string;
  campaignName: string;
  referenceCode: string;
  total: number;
  itemCount: number;
  createdAt: string;
  read: boolean;
};

const NOTIF_PREVIEW_LIMIT = 8;

const deletePath: Record<DeletableKind, string> = {
  event: '/api/admin/events',
  officer: '/api/admin/officers',
  news: '/api/admin/news',
};

/** Parse a fetch response as JSON, throwing the API's `error` message when it is not OK. */
async function readJson(response: Response, fallback: string) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error || fallback);
  return payload;
}

export async function sendJson(url: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body: unknown, fallback: string) {
  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return readJson(response, fallback);
}

export async function uploadAdminFile(original: File): Promise<string> {
  const file = await shrinkImage(original);
  const body = new FormData();
  body.append('file', file);
  const response = await fetch('/api/admin/upload', { method: 'POST', credentials: 'include', body });
  const data = await readJson(response, `Upload failed for ${file.name}`);
  return data.url as string;
}

function useAdminDataState(username: string) {
  const { toast } = useAdminToast();
  const { lastReadAt, markAllRead } = useAdminNotifLastRead(username);
  const [booting, setBooting] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [fundsRefreshSignal, setFundsRefreshSignal] = useState(0);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [officers, setOfficers] = useState<OfficerItem[]>([]);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [petitioners, setPetitioners] = useState<PetitionerItem[]>([]);
  const [orders, setOrders] = useState<CampaignOrderItem[]>([]);
  const [admins, setAdmins] = useState<AdminUserItem[]>([]);
  const [landing, setLanding] = useState<LandingData>({});

  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);

  const fetchAll = useCallback(
    async (opts?: { boot?: boolean; silent?: boolean }) => {
      if (!opts?.silent) setRefreshing(true);
      try {
        const endpoints = ['landing', 'events', 'officers', 'news', 'petitioners', 'accounts'];
        const [core, ord] = await Promise.all([
          Promise.all(endpoints.map((name) => fetch(`/api/admin/${name}`, { credentials: 'include' }))),
          fetch('/api/admin/funds/orders', { credentials: 'include' }),
        ]);
        const failed = core.flatMap((r, i) => (r.ok ? [] : [`${endpoints[i]} ${r.status}`]));
        if (failed.length) throw new Error(failed.join(', '));

        const [ld, ev, of, nw, pt, ac] = await Promise.all(core.map((r) => r.json()));
        const ordJson = ord.ok ? await ord.json() : { orders: [] };

        setLanding(ld.landing || {});
        setEvents(ev.events || []);
        setOfficers(of.officers || []);
        setNews(nw.news || []);
        setPetitioners(pt.petitioners || []);
        setAdmins(ac.admins || []);
        setOrders(ordJson.orders || []);
        setLoadError('');
      } catch (err) {
        console.error(err);
        const msg = err instanceof Error ? err.message : String(err);
        if (opts?.boot) setLoadError(`Could not load dashboard data: ${msg}`);
        else if (!opts?.silent) toast('error', 'Could not refresh data.');
      } finally {
        setRefreshing(false);
        setBooting(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void fetchAll({ boot: true });
  }, [fetchAll]);

  // Live updates: the server pushes an event whenever petitions or orders change.
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;

    const refreshQuietly = async () => {
      if (disposed) return;
      if (inFlightRef.current) {
        queuedRef.current = true;
        return;
      }
      inFlightRef.current = true;
      try {
        await fetchAll({ silent: true });
      } finally {
        inFlightRef.current = false;
        if (queuedRef.current && !disposed) {
          queuedRef.current = false;
          void refreshQuietly();
        }
      }
    };

    const connect = () => {
      if (disposed) return;
      source = new EventSource('/api/admin/realtime');
      const onData = () => void refreshQuietly();
      source.addEventListener('petitioners', onData);
      source.addEventListener('orders', () => {
        setFundsRefreshSignal((value) => value + 1);
        void refreshQuietly();
      });
      source.onerror = () => {
        if (disposed) return;
        source?.close();
        source = null;
        reconnectTimer ??= setTimeout(() => {
          reconnectTimer = undefined;
          connect();
        }, 3000);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [fetchAll]);

  const refresh = useCallback(async () => {
    await fetchAll();
    setFundsRefreshSignal((value) => value + 1);
  }, [fetchAll]);

  const saveEvent = useCallback(
    async (form: Omit<EventItem, 'id'> & { id: number }) => {
      if (form.id) await sendJson(`/api/admin/events/${form.id}`, 'PUT', form, 'Could not update event.');
      else await sendJson('/api/admin/events', 'POST', form, 'Could not create event.');
      await fetchAll({ silent: true });
    },
    [fetchAll],
  );

  const saveOfficer = useCallback(
    async (form: OfficerItem) => {
      if (form.id) await sendJson(`/api/admin/officers/${form.id}`, 'PUT', form, 'Could not update officer.');
      else await sendJson('/api/admin/officers', 'POST', form, 'Could not add officer.');
      await fetchAll({ silent: true });
    },
    [fetchAll],
  );

  const saveNews = useCallback(
    async (form: Record<string, unknown> & { id: number }) => {
      if (form.id) await sendJson(`/api/admin/news/${form.id}`, 'PUT', form, 'Could not update news.');
      else await sendJson('/api/admin/news', 'POST', form, 'Could not create news.');
      await fetchAll({ silent: true });
    },
    [fetchAll],
  );

  const remove = useCallback(
    async (kind: DeletableKind, id: number) => {
      const response = await fetch(`${deletePath[kind]}/${id}`, { method: 'DELETE', credentials: 'include' });
      await readJson(response, 'Could not delete.');
      await fetchAll({ silent: true });
    },
    [fetchAll],
  );

  /** Optimistically sets the status, rolls back on failure, and reports the approval email. */
  const setPetitionerStatus = useCallback(
    async (ids: number[], status: PetitionerStatus) => {
      const before = petitioners;
      setPetitioners((prev) => prev.map((p) => (ids.includes(p.id) ? { ...p, status } : p)));
      try {
        const results = await Promise.all(
          ids.map((id) => sendJson('/api/admin/petitioners', 'PUT', { id, status }, 'Could not update status.')),
        );
        await fetchAll({ silent: true });
        const mailed = results.filter((r) => r?.mailSent).length;
        const noun = ids.length === 1 ? 'petition' : `${ids.length} petitions`;
        toast(
          'success',
          status === 'Approved' && mailed
            ? `Approved ${noun} and emailed the parent consent PDF.`
            : status === 'Initiated'
              ? `Marked ${ids.length === 1 ? 'member' : `${ids.length} members`} as Sir Knight.`
              : `Marked ${noun} ${status.toLowerCase()}.`,
        );
      } catch (err) {
        setPetitioners(before);
        toast('error', err instanceof Error ? err.message : 'Could not update status.');
      }
    },
    [fetchAll, petitioners, toast],
  );

  const setPetitionerDegreeYear = useCallback(
    async (id: number, degreeYear: number | null) => {
      try {
        await sendJson('/api/admin/petitioners', 'PATCH', { id, degreeYear }, 'Could not save the degree year.');
        await fetchAll({ silent: true });
        toast('success', 'Degree year saved.');
      } catch (err) {
        toast('error', err instanceof Error ? err.message : 'Could not save the degree year.');
      }
    },
    [fetchAll, toast],
  );

  /** Adds a member by hand as a petitioner or Sir Knight. Throws so the form can show the error. */
  const addMember = useCallback(
    async (form: Record<string, unknown> & { status: 'Approved' | 'Initiated' }) => {
      await sendJson('/api/admin/petitioners', 'POST', form, 'Could not add the member.');
      await fetchAll({ silent: true });
    },
    [fetchAll],
  );

  const deletePetitioners = useCallback(
    async (ids: number[]) => {
      const before = petitioners;
      setPetitioners((prev) => prev.filter((p) => !ids.includes(p.id)));
      try {
        await sendJson('/api/admin/petitioners', 'DELETE', { ids }, 'Could not delete.');
        await fetchAll({ silent: true });
        toast('success', ids.length === 1 ? 'Petition deleted.' : `${ids.length} petitions deleted.`);
      } catch (err) {
        setPetitioners(before);
        toast('error', err instanceof Error ? err.message : 'Could not delete.');
      }
    },
    [fetchAll, petitioners, toast],
  );

  /**
   * Optimistic status/note change for one or many orders. With `notify`, the server emails the buyers
   * (optionally with `message`); `action: 'email'` sends `message` without changing status.
   * Resolves with how many emails went out.
   */
  const updateOrders = useCallback(
    async (
      ids: number[],
      patch: { status?: OrderStatus; admin_note?: string; notify?: boolean; message?: string; action?: 'email' },
    ): Promise<{ emailed: number; failed: number }> => {
      const before = orders;
      const now = new Date().toISOString();
      const { status, admin_note } = patch;
      if (status !== undefined || admin_note !== undefined) {
        setOrders((prev) =>
          prev.map((o) => {
            if (!ids.includes(o.id)) return o;
            const next = { ...o };
            if (admin_note !== undefined) next.admin_note = admin_note;
            if (status) {
              next.status = status;
              const rank = { pending: 0, paid: 1, ready: 2, claimed: 3, cancelled: -1 }[status];
              if (rank >= 1) next.paid_at = o.paid_at ?? now;
              if (rank >= 2) next.ready_at = o.ready_at ?? now;
              if (rank >= 3) next.claimed_at = o.claimed_at ?? now;
              if (rank === 0) next.paid_at = null;
              if (rank >= 0 && rank < 2) next.ready_at = null;
              if (rank >= 0 && rank < 3) next.claimed_at = null;
            }
            return next;
          }),
        );
      }
      try {
        const res = await sendJson('/api/admin/funds/orders', 'PATCH', { ids, ...patch }, 'Could not update the order.');
        setFundsRefreshSignal((value) => value + 1);
        return { emailed: Number(res?.emailed ?? 0), failed: Number(res?.failed ?? 0) };
      } catch (err) {
        setOrders(before);
        throw err;
      }
    },
    [orders],
  );

  const notifications = useMemo(() => {
    const byNewest = (a?: string, b?: string) =>
      (b ? new Date(b).getTime() : 0) - (a ? new Date(a).getTime() : 0);

    const pending = petitioners
      .filter((p) => p.status.toLowerCase() === 'pending')
      .sort((a, b) => byNewest(a.submitted_at, b.submitted_at) || b.id - a.id);
    const sortedOrders = [...orders].sort((a, b) => byNewest(a.created_at, b.created_at) || b.id - a.id);

    const petitionerPreviews: PetitionerNotifPreview[] = pending.slice(0, NOTIF_PREVIEW_LIMIT).map((p) => ({
      id: p.id,
      name: p.name,
      submittedAt: p.submitted_at ?? '',
      read: notificationEventTimeOrMin(p.submitted_at) <= lastReadAt,
    }));
    const orderPreviews: OrderNotifPreview[] = sortedOrders.slice(0, NOTIF_PREVIEW_LIMIT).map((o) => ({
      id: o.id,
      brotherName: o.brother_name,
      campaignName: o.campaign_name || 'Fundraiser',
      referenceCode: o.reference_code || `#${o.id}`,
      total: Number(o.total_amount ?? 0),
      itemCount: (o.items ?? []).reduce((n, i) => n + Number(i.quantity || 0), 0),
      createdAt: o.created_at,
      read: notificationEventTimeOrMin(o.created_at) <= lastReadAt,
    }));

    const unreadPetitions = pending.filter((p) => notificationEventTimeOrMin(p.submitted_at) > lastReadAt).length;
    const unreadOrders = orders.filter((o) => notificationEventTimeOrMin(o.created_at) > lastReadAt).length;
    const pendingOrders = orders.filter((o) => o.status === 'pending').length;

    return {
      petitionerPreviews,
      orderPreviews,
      unreadPetitions,
      unreadOrders,
      pendingOrders,
      unreadTotal: unreadPetitions + unreadOrders,
      markAllRead,
    };
  }, [petitioners, orders, lastReadAt, markAllRead]);

  return {
    booting,
    loadError,
    refreshing,
    fundsRefreshSignal,
    landing,
    events,
    officers,
    news,
    petitioners,
    orders,
    updateOrders,
    admins,
    notifications,
    fetchAll,
    refresh,
    saveEvent,
    saveOfficer,
    saveNews,
    remove,
    setPetitionerStatus,
    setPetitionerDegreeYear,
    addMember,
    deletePetitioners,
  };
}

export type AdminData = ReturnType<typeof useAdminDataState> & {
  username: string;
  currentAdminId: number;
  role: AdminAccountRole;
  /** Admin role only: may delete records and manage accounts. Standard users can add and edit. */
  canDelete: boolean;
};

const AdminDataContext = createContext<AdminData | null>(null);

export function useAdminData() {
  const ctx = useContext(AdminDataContext);
  if (!ctx) throw new Error('useAdminData must be used within AdminDataProvider');
  return ctx;
}

export function AdminDataProvider({
  username,
  currentAdminId,
  role,
  children,
}: {
  username: string;
  currentAdminId: number;
  role: AdminAccountRole;
  children: React.ReactNode;
}) {
  const state = useAdminDataState(username);
  return (
    <AdminDataContext.Provider value={{ ...state, username, currentAdminId, role, canDelete: isFullAdmin(role) }}>
      {children}
    </AdminDataContext.Provider>
  );
}
