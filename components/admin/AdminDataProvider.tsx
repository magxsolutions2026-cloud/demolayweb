'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { notificationEventTimeOrMin, useAdminNotifLastRead } from '@/lib/adminNotifLastRead';
import { useAdminToast } from '@/components/admin/ToastContext';
import type {
  AdminUserItem,
  CampaignOrderItem,
  OrderStatus,
  EventItem,
  LandingData,
  NewsItem,
  OfficerItem,
  PetitionerItem,
  SubscriberItem,
} from '@/components/admin/types';

export type PetitionerStatus = 'Pending' | 'Approved' | 'Declined';
export type DeletableKind = 'event' | 'officer' | 'news';

export type PetitionerNotifPreview = { id: number; name: string; submittedAt: string; read: boolean };
export type SubscriberNotifPreview = { id: number; email: string; dateSubscribed: string; read: boolean };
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

const DAY_MS = 24 * 60 * 60 * 1000;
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

const MAX_IMAGE_EDGE = 1600;

/** Shrinks big photos (phone cameras) to max 1600px JPEG/WebP before upload. GIFs and small files pass through. */
async function shrinkImage(file: File): Promise<File> {
  if (file.type === 'image/gif' || !file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const type = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/webp' ? '.webp' : '.jpg');
    return new File([blob], name, { type });
  } catch {
    return file; // unsupported format (e.g. HEIC): let the server decide
  }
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
  const [subscribers, setSubscribers] = useState<SubscriberItem[]>([]);
  const [orders, setOrders] = useState<CampaignOrderItem[]>([]);
  const [admins, setAdmins] = useState<AdminUserItem[]>([]);
  const [landing, setLanding] = useState<LandingData>({});

  const inFlightRef = useRef(false);
  const queuedRef = useRef(false);

  const fetchAll = useCallback(
    async (opts?: { boot?: boolean; silent?: boolean }) => {
      if (!opts?.silent) setRefreshing(true);
      try {
        const endpoints = ['landing', 'events', 'officers', 'news', 'petitioners', 'subscribers', 'accounts'];
        const [core, ord] = await Promise.all([
          Promise.all(endpoints.map((name) => fetch(`/api/admin/${name}`, { credentials: 'include' }))),
          fetch('/api/admin/funds/orders', { credentials: 'include' }),
        ]);
        const failed = core.flatMap((r, i) => (r.ok ? [] : [`${endpoints[i]} ${r.status}`]));
        if (failed.length) throw new Error(failed.join(', '));

        const [ld, ev, of, nw, pt, sb, ac] = await Promise.all(core.map((r) => r.json()));
        const ordJson = ord.ok ? await ord.json() : { orders: [] };

        setLanding(ld.landing || {});
        setEvents(ev.events || []);
        setOfficers(of.officers || []);
        setNews(nw.news || []);
        setPetitioners(pt.petitioners || []);
        setSubscribers(sb.subscribers || []);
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

  // Live updates: the server pushes an event whenever petitions, subscribers or orders change.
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
      source.addEventListener('subscribers', onData);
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

  /** Returns the API payload so the caller can report whether the newsletter went out. */
  const saveNews = useCallback(
    async (form: Record<string, unknown> & { id: number }) => {
      const payload = form.id
        ? await sendJson(`/api/admin/news/${form.id}`, 'PUT', form, 'Could not update news.')
        : await sendJson('/api/admin/news', 'POST', form, 'Could not create news.');
      await fetchAll({ silent: true });
      return payload as { mailSent?: boolean; mailError?: string };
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
            : `Marked ${noun} ${status.toLowerCase()}.`,
        );
      } catch (err) {
        setPetitioners(before);
        toast('error', err instanceof Error ? err.message : 'Could not update status.');
      }
    },
    [fetchAll, petitioners, toast],
  );

  /** Optimistic status/note change for one or many orders. */
  const updateOrders = useCallback(
    async (ids: number[], patch: { status?: OrderStatus; admin_note?: string }) => {
      const before = orders;
      const now = new Date().toISOString();
      setOrders((prev) =>
        prev.map((o) => {
          if (!ids.includes(o.id)) return o;
          const next = { ...o, ...patch };
          if (patch.status === 'paid' || patch.status === 'claimed') next.paid_at = o.paid_at ?? now;
          if (patch.status === 'claimed') next.claimed_at = o.claimed_at ?? now;
          if (patch.status === 'pending') next.paid_at = null;
          if (patch.status === 'pending' || patch.status === 'paid') next.claimed_at = null;
          return next;
        }),
      );
      try {
        await sendJson('/api/admin/funds/orders', 'PATCH', { ids, ...patch }, 'Could not update the order.');
        setFundsRefreshSignal((value) => value + 1);
      } catch (err) {
        setOrders(before);
        throw err;
      }
    },
    [orders],
  );

  const notifications = useMemo(() => {
    const weekAgo = Date.now() - 7 * DAY_MS;
    const byNewest = (a?: string, b?: string) =>
      (b ? new Date(b).getTime() : 0) - (a ? new Date(a).getTime() : 0);

    const pending = petitioners
      .filter((p) => p.status.toLowerCase() === 'pending')
      .sort((a, b) => byNewest(a.submitted_at, b.submitted_at) || b.id - a.id);
    const recentSubs = subscribers
      .filter((s) => notificationEventTimeOrMin(s.date_subscribed) >= weekAgo)
      .sort((a, b) => byNewest(a.date_subscribed, b.date_subscribed));
    const sortedOrders = [...orders].sort((a, b) => byNewest(a.created_at, b.created_at) || b.id - a.id);

    const petitionerPreviews: PetitionerNotifPreview[] = pending.slice(0, NOTIF_PREVIEW_LIMIT).map((p) => ({
      id: p.id,
      name: p.name,
      submittedAt: p.submitted_at ?? '',
      read: notificationEventTimeOrMin(p.submitted_at) <= lastReadAt,
    }));
    const subscriberPreviews: SubscriberNotifPreview[] = recentSubs.slice(0, NOTIF_PREVIEW_LIMIT).map((s) => ({
      id: s.id,
      email: s.email,
      dateSubscribed: s.date_subscribed,
      read: notificationEventTimeOrMin(s.date_subscribed) <= lastReadAt,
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
    const unreadSubscribers = recentSubs.filter((s) => notificationEventTimeOrMin(s.date_subscribed) > lastReadAt).length;
    const unreadOrders = orders.filter((o) => notificationEventTimeOrMin(o.created_at) > lastReadAt).length;
    const pendingOrders = orders.filter((o) => o.status === 'pending').length;

    return {
      petitionerPreviews,
      subscriberPreviews,
      orderPreviews,
      unreadPetitions,
      unreadSubscribers,
      unreadOrders,
      pendingOrders,
      unreadTotal: unreadPetitions + unreadSubscribers + unreadOrders,
      markAllRead,
    };
  }, [petitioners, subscribers, orders, lastReadAt, markAllRead]);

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
    subscribers,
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
  };
}

export type AdminData = ReturnType<typeof useAdminDataState> & { username: string; currentAdminId: number };

const AdminDataContext = createContext<AdminData | null>(null);

export function useAdminData() {
  const ctx = useContext(AdminDataContext);
  if (!ctx) throw new Error('useAdminData must be used within AdminDataProvider');
  return ctx;
}

export function AdminDataProvider({
  username,
  currentAdminId,
  children,
}: {
  username: string;
  currentAdminId: number;
  children: React.ReactNode;
}) {
  const state = useAdminDataState(username);
  return (
    <AdminDataContext.Provider value={{ ...state, username, currentAdminId }}>{children}</AdminDataContext.Provider>
  );
}
