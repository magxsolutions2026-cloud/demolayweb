'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ADMIN_BASE } from '@/components/admin/shell/nav';
import { useAdminData } from '@/components/admin/AdminDataProvider';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Download,
  HandCoins,
  LayoutDashboard,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatCurrency } from '@/lib/formatCurrency';
import { formatRelativeTime } from '@/lib/formatRelativeTime';
import { AdminGhostButton, AdminPrimaryButton } from '@/components/admin/AdminButtons';
import { ConfirmModal } from '@/components/admin/ConfirmModal';
import { DashboardModal } from '@/components/admin/DashboardModal';
import { AdminField, adminInputClass } from '@/components/admin/AdminFormFields';
import { StatusChip } from '@/components/admin/ui/StatusChip';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { AdminPagination } from '@/components/admin/AdminPagination';
import { PageHeader } from '@/components/admin/ui/PageHeader';
import type { MonthlyPoint, TypeSlice, CategorySlice } from '@/components/admin/funds/FundsCharts';
import { useCountUp } from '@/components/admin/funds/useCountUp';
import { CategoryBars, SourcesDonut } from '@/components/admin/funds/FundsBreakdown';
import { Ring } from '@/components/admin/ui/Ring';
import { newWorkbook, saveXlsx, XSheet } from '@/components/admin/excel/xlsxKit';

const FundsTrendChart = dynamic(
  () => import('@/components/admin/funds/FundsCharts').then((m) => m.FundsTrendChart),
  {
    ssr: false,
    loading: () => <div className="h-[260px] animate-pulse rounded-2xl bg-white/[0.03]" />,
  },
);

type ToastFn = (type: 'success' | 'error', message: string) => void;

type FundSourceRow = {
  id: number;
  title: string;
  amount: number | string;
  source_type: string;
  /** Shown when `source_type` is `other`. */
  source_specify?: string | null;
  source_date: string;
  description: string | null;
  campaign_id: number | null;
  campaign_name?: string | null;
  /** Set on read-only rows built from paid fundraiser orders (one per drive per payment day). */
  auto?: { count: number; campaignId: number | null };
};

type OrderDay = { campaign_id: number | null; campaign_name: string | null; day: string; count: number | string; amount: number | string };

/** Paid orders as read-only Income rows; negative ids never clash with real ones. */
function orderDayRows(days: OrderDay[]): FundSourceRow[] {
  return days.map((d, i) => {
    const count = Number(d.count) || 0;
    return {
      id: -(i + 1),
      title: `${d.campaign_name || 'Fundraiser'} — ${count} paid ${count === 1 ? 'order' : 'orders'}`,
      amount: num(d.amount),
      source_type: 'orders',
      source_date: String(d.day).slice(0, 10),
      description: null,
      campaign_id: d.campaign_id,
      auto: { count, campaignId: d.campaign_id },
    };
  });
}

type DisbursementRow = {
  id: number;
  title: string;
  amount: number | string;
  category: string;
  disbursement_date: string;
  purpose: string | null;
  campaign_id?: number | null;
  campaign_name?: string | null;
};

type CampaignRow = {
  id: number;
  name: string;
  slug?: string | null;
  goal_amount: number | string;
  start_date: string;
  end_date: string;
  status: string;
  campaign_type?: string;
  summary?: string | null;
  description?: string | null;
  cover_image_url?: string | null;
  image_urls?: string[];
  raised?: number | string;
  expenses?: number | string;
  order_count?: number | string;
};

type ActivityRow = { id: number; action_type: string; message: string; created_at: string };

type FundsSummary = {
  balance: number;
  totalRaised: number;
  totalDisbursed: number;
  activeCampaigns: number;
  monthlySeries: MonthlyPoint[];
  sourcesByType: TypeSlice[];
  disbursementsByCategory: CategorySlice[];
  activity: ActivityRow[];
};

const PAGE = 8;
const TABS = [
  { id: 'dashboard' as const, label: 'Summary', icon: LayoutDashboard },
  { id: 'sources' as const, label: 'Income', icon: PiggyBank },
  { id: 'disbursements' as const, label: 'Expenses', icon: ArrowDownRight },
  { id: 'reports' as const, label: 'Reports', icon: BarChart3 },
];

export type FundsTabId = (typeof TABS)[number]['id'];

const SOURCE_OPTIONS = [
  { value: 'donations', label: 'Donations' },
  { value: 'events', label: 'Events' },
  { value: 'contributions', label: 'Contributions' },
  { value: 'sponsors', label: 'Sponsors' },
  { value: 'other', label: 'Other' },
];

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
}

function categoryBorder(cat: string): string {
  const c = cat.toLowerCase();
  if (c.includes('event')) return 'border-l-emerald-400/90';
  if (c.includes('charity') || c.includes('help')) return 'border-l-sky-400/90';
  if (c.includes('supplies') || c.includes('material')) return 'border-l-amber-400/90';
  if (c.includes('travel') || c.includes('transport')) return 'border-l-violet-400/90';
  return 'border-l-gold/70';
}

const SOURCE_TYPE_LABEL: Record<string, string> = {
  donations: 'Donations',
  events: 'Events',
  contributions: 'Contributions',
  sponsors: 'Sponsors',
  other: 'Other',
  orders: 'Fundraiser orders',
};

function fundSourceTypeLabel(row: FundSourceRow): string {
  if (row.source_type === 'other' && row.source_specify?.trim()) {
    return `Other — ${row.source_specify.trim()}`;
  }
  return SOURCE_TYPE_LABEL[row.source_type] || row.source_type;
}



type LedgerTerm = { id: number; title: string; start: string; end: string; mc: string | null };

/** The officers' term whose dates (inclusive) contain `date`; the latest-starting one wins on overlap. */
function termFor(terms: LedgerTerm[], date: string): LedgerTerm | null {
  const day = String(date ?? '').slice(0, 10);
  let hit: LedgerTerm | null = null;
  for (const t of terms) {
    if (day >= t.start && day <= t.end && (!hit || t.start > hit.start)) hit = t;
  }
  return hit;
}

const termText = (t: LedgerTerm | null) => (t ? `${t.title}${t.mc ? ` · MC ${t.mc}` : ''}` : 'No term');

/** Term filter value: 'all', 'none', or a term id. */
function matchesTerm(t: LedgerTerm | null, filter: string) {
  if (filter === 'all') return true;
  if (filter === 'none') return !t;
  return t?.id === Number(filter);
}

function TermChip({ term }: { term: LedgerTerm | null }) {
  return (
    <span className="mt-2 inline-flex">
      <StatusChip tone={term ? 'gold' : 'muted'}>{termText(term)}</StatusChip>
    </span>
  );
}

export function FundsWorkspace({
  toast,
  chapterName,
  activeTab,
  onTabChange,
  refreshSignal = 0,
}: {
  toast: ToastFn;
  chapterName?: string | null;
  activeTab?: FundsTabId;
  onTabChange?: (tab: FundsTabId) => void;
  refreshSignal?: number;
}) {
  const { canDelete } = useAdminData();
  const [internalTab, setInternalTab] = useState<FundsTabId>('dashboard');
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState('');
  const hasMountedRefreshSignal = useRef(false);

  const tab = activeTab ?? internalTab;
  const setTab = useCallback(
    (nextTab: FundsTabId) => {
      if (activeTab === undefined) {
        setInternalTab(nextTab);
      }
      onTabChange?.(nextTab);
    },
    [activeTab, onTabChange],
  );

  const [summary, setSummary] = useState<FundsSummary | null>(null);
  const [sources, setSources] = useState<FundSourceRow[]>([]);
  const [orderRows, setOrderRows] = useState<FundSourceRow[]>([]);
  const [disbursements, setDisbursements] = useState<DisbursementRow[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [terms, setTerms] = useState<LedgerTerm[]>([]);
  const [srcTerm, setSrcTerm] = useState('all');
  const [disTerm, setDisTerm] = useState('all');

  const [srcSearch, setSrcSearch] = useState('');
  const [srcSort, setSrcSort] = useState<'date' | 'amount'>('date');
  const [srcOrder, setSrcOrder] = useState<'asc' | 'desc'>('desc');
  const [srcPage, setSrcPage] = useState(1);

  const [disSearch, setDisSearch] = useState('');
  const [disSort, setDisSort] = useState<'date' | 'amount'>('date');
  const [disOrder, setDisOrder] = useState<'asc' | 'desc'>('desc');
  const [disPage, setDisPage] = useState(1);

  const [sourceModal, setSourceModal] = useState(false);
  const [sourceEdit, setSourceEdit] = useState<FundSourceRow | null>(null);
  const [disModal, setDisModal] = useState(false);
  const [disEdit, setDisEdit] = useState<DisbursementRow | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<
    { kind: 'source' | 'dis'; id: number; title: string } | null
  >(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoadErr('');
    try {
      const [sRes, srcRes, dRes, cRes] = await Promise.all([
        fetch('/api/admin/funds/summary', { credentials: 'include' }),
        fetch('/api/admin/funds/sources', { credentials: 'include' }),
        fetch('/api/admin/funds/disbursements', { credentials: 'include' }),
        fetch('/api/admin/funds/campaigns', { credentials: 'include' }),
      ]);
      if (!sRes.ok) {
        const j = await sRes.json().catch(() => ({}));
        throw new Error(j.error || `Summary ${sRes.status}`);
      }
      if (!srcRes.ok || !dRes.ok || !cRes.ok) throw new Error('Could not load funds data');

      const sJson = await sRes.json();
      const srcJson = await srcRes.json();
      const dJson = await dRes.json();
      const cJson = await cRes.json();

      setSummary({
        balance: num(sJson.balance),
        totalRaised: num(sJson.totalRaised),
        totalDisbursed: num(sJson.totalDisbursed),
        activeCampaigns: num(sJson.activeCampaigns),
        monthlySeries: sJson.monthlySeries || [],
        sourcesByType: sJson.sourcesByType || [],
        disbursementsByCategory: sJson.disbursementsByCategory || [],
        activity: sJson.activity || [],
      });
      setSources(srcJson.sources || []);
      setOrderRows(orderDayRows(srcJson.orderDays || []));
      setDisbursements(dJson.disbursements || []);
      setCampaigns(cJson.campaigns || []);
      // Terms are optional: the ledger still loads if the terms migration has not been applied.
      const tRes = await fetch('/api/admin/terms', { credentials: 'include' }).catch(() => null);
      const tJson = tRes?.ok ? await tRes.json().catch(() => ({})) : {};
      setTerms(
        (Array.isArray(tJson.terms) ? tJson.terms : []).map(
          (t: { id: number; title: string; start_date: string; end_date: string; masterCouncilor: string | null }) => ({
            id: Number(t.id),
            title: t.title,
            start: String(t.start_date).slice(0, 10),
            end: String(t.end_date).slice(0, 10),
            mc: t.masterCouncilor ?? null,
          }),
        ),
      );
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : 'Failed to load funds');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!hasMountedRefreshSignal.current) {
      hasMountedRefreshSignal.current = true;
      return;
    }
    void refresh();
  }, [refreshSignal, refresh]);

  const balanceAnim = useCountUp(summary?.balance ?? 0);
  const raisedAnim = useCountUp(summary?.totalRaised ?? 0);
  const disbAnim = useCountUp(summary?.totalDisbursed ?? 0);
  const campAnim = useCountUp(summary?.activeCampaigns ?? 0);

  const filteredSources = useMemo(() => {
    const q = srcSearch.trim().toLowerCase();
    let rows = [...sources, ...orderRows];
    if (q) {
      rows = rows.filter((r) => {
        const spec = String(r.source_specify || '').toLowerCase();
        return (
          String(r.title).toLowerCase().includes(q) ||
          String(r.description || '').toLowerCase().includes(q) ||
          spec.includes(q) ||
          termText(termFor(terms, r.source_date)).toLowerCase().includes(q)
        );
      });
    }
    rows = rows.filter((r) => matchesTerm(termFor(terms, r.source_date), srcTerm));
    rows.sort((a, b) => {
      if (srcSort === 'amount') {
        const d = num(a.amount) - num(b.amount);
        return srcOrder === 'asc' ? d : -d;
      }
      const ta = new Date(a.source_date).getTime();
      const tb = new Date(b.source_date).getTime();
      const d = ta - tb;
      return srcOrder === 'asc' ? d : -d;
    });
    return rows;
  }, [sources, orderRows, srcSearch, srcSort, srcOrder, terms, srcTerm]);

  const srcPages = Math.max(1, Math.ceil(filteredSources.length / PAGE));
  const srcSlice = filteredSources.slice((srcPage - 1) * PAGE, srcPage * PAGE);

  const filteredDis = useMemo(() => {
    const q = disSearch.trim().toLowerCase();
    let rows = [...disbursements];
    if (q) {
      rows = rows.filter(
        (r) =>
          String(r.title).toLowerCase().includes(q) ||
          String(r.purpose || '').toLowerCase().includes(q) ||
          String(r.category).toLowerCase().includes(q) ||
          termText(termFor(terms, r.disbursement_date)).toLowerCase().includes(q),
      );
    }
    rows = rows.filter((r) => matchesTerm(termFor(terms, r.disbursement_date), disTerm));
    rows.sort((a, b) => {
      if (disSort === 'amount') {
        const d = num(a.amount) - num(b.amount);
        return disOrder === 'asc' ? d : -d;
      }
      const ta = new Date(a.disbursement_date).getTime();
      const tb = new Date(b.disbursement_date).getTime();
      const d = ta - tb;
      return disOrder === 'asc' ? d : -d;
    });
    return rows;
  }, [disbursements, disSearch, disSort, disOrder, terms, disTerm]);

  const disPages = Math.max(1, Math.ceil(filteredDis.length / PAGE));
  const disSlice = filteredDis.slice((disPage - 1) * PAGE, disPage * PAGE);

  useEffect(() => {
    setSrcPage(1);
  }, [srcSearch, srcSort, srcOrder, srcTerm]);
  useEffect(() => {
    setDisPage(1);
  }, [disSearch, disSort, disOrder, disTerm]);

  const runDelete = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      let path = '';
      if (deleteTarget.kind === 'source') path = `/api/admin/funds/sources/${deleteTarget.id}`;
      if (deleteTarget.kind === 'dis') path = `/api/admin/funds/disbursements/${deleteTarget.id}`;
      const r = await fetch(path, { method: 'DELETE', credentials: 'include' });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || 'Delete failed');
      }
      setDeleteTarget(null);
      await refresh();
      toast('success', 'Deleted.');
    } catch (error) {
      toast('error', error instanceof Error ? error.message : 'Could not delete.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const downloadXlsx = async () => {
    if (!summary) return;
    try {
      const wb = await newWorkbook();
      const today = new Date().toISOString().slice(0, 10);
      const asOf = `As of ${new Date().toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric' })}`;

      const sum = new XSheet(wb, 'Summary', [{ header: 'Month' }, { header: 'Income', type: 'money' }, { header: 'Expenses', type: 'money' }, { header: 'Net', type: 'money' }], {
        title: 'Chapter Funds Report',
        subtitle: asOf,
      });
      sum.pair('Balance', summary.balance, 'money', true);
      sum.pair('Total income', summary.totalRaised);
      sum.pair('Total expenses', summary.totalDisbursed);
      sum.blank();
      sum.header();
      summary.monthlySeries.forEach((m) => sum.row([m.month, num(m.raised), num(m.disbursed), num(m.raised) - num(m.disbursed)]));
      const mIn = summary.monthlySeries.reduce((n, m) => n + num(m.raised), 0);
      const mOut = summary.monthlySeries.reduce((n, m) => n + num(m.disbursed), 0);
      sum.total('Total', { 1: mIn, 2: mOut, 3: mIn - mOut }, { strong: true });
      sum.fit();
      sum.ws.getColumn(1).width = Math.max(sum.ws.getColumn(1).width ?? 0, 18);

      const ledgerCols = (kind: string) => [
        { header: 'Date', type: 'date' as const },
        { header: 'Title' },
        { header: kind },
        { header: 'Amount', type: 'money' as const },
        { header: 'Term' },
        { header: 'Master Councilor' },
      ];
      const income = [...sources, ...orderRows].sort((x, y) => String(x.source_date).localeCompare(String(y.source_date)));
      const inc = new XSheet(wb, 'Income', ledgerCols('Type'), { title: 'Income', subtitle: asOf });
      inc.header();
      income.forEach((r) => {
        const t = termFor(terms, r.source_date);
        inc.row([r.source_date, r.title, r.auto ? 'Fundraiser orders' : fundSourceTypeLabel(r), num(r.amount), t?.title, t?.mc]);
      });
      inc.total(`Total · ${income.length} entries`, { 3: income.reduce((n, r) => n + num(r.amount), 0) }, { strong: true });
      inc.filter();
      inc.fit();

      const spent = [...disbursements].sort((x, y) => String(x.disbursement_date).localeCompare(String(y.disbursement_date)));
      const exp = new XSheet(wb, 'Expenses', ledgerCols('Category'), { title: 'Expenses', subtitle: asOf });
      exp.header();
      spent.forEach((r) => {
        const t = termFor(terms, r.disbursement_date);
        exp.row([r.disbursement_date, r.title, r.category, num(r.amount), t?.title, t?.mc]);
      });
      exp.total(`Total · ${spent.length} entries`, { 3: spent.reduce((n, r) => n + num(r.amount), 0) }, { strong: true });
      exp.filter();
      exp.fit();

      await saveXlsx(wb, `chapter-funds-${today}`);
      toast('success', 'Excel file downloaded.');
    } catch {
      toast('error', 'Could not build the Excel file.');
    }
  };


  if (loading) {
    return (
      <div className="space-y-4">
        <div className="bg-white/[0.04] h-12 animate-pulse rounded-xl" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="border-gold/15 bg-white/[0.03] h-28 animate-pulse rounded-2xl border" />
          ))}
        </div>
        <div className="border-gold/15 bg-white/[0.03] h-96 animate-pulse rounded-2xl border" />
      </div>
    );
  }

  if (loadErr || !summary) {
    return (
      <AdminEmptyState
        title="Funds module unavailable"
        description={
          loadErr ||
          'Could not load data. Run db-init.sql and db-migration-campaign-products.sql on the database, then refresh.'
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={chapterName?.trim() ? `Finance · ${chapterName}` : 'Finance'}
        title="Funds ledger"
        lead="Chapter income, expenses and balance. Fundraiser orders are under Orders."
      />
      <nav aria-label="Funds sections" className="cs-tabs -mt-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              className="cs-tab-btn"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
            >
              <Icon aria-hidden />
              {t.label}
            </button>
          );
        })}
      </nav>

      <AnimatePresence mode="wait">
        {tab === 'dashboard' && (
          <motion.div
            key="dash"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
          >
            <div className="grid grid-cols-1 gap-[14px] xl:grid-cols-12">
              <section className="cs-tile flex flex-col p-5 xl:col-span-4">
                <div className="mb-4">
                  <p className="cs-tile-title">Chapter balance</p>
                  <p className="cs-tile-sub">Income minus expenses</p>
                </div>
                <div className="flex flex-1 flex-wrap items-center justify-center gap-6">
                  <Ring
                    value={Math.max(0, summary.balance)}
                    total={summary.totalRaised}
                    size={156}
                    center={
                      <>
                        <p className="font-[family-name:var(--font-display)] text-xl font-extrabold text-[var(--cs-ink)]">
                          {formatCurrency(balanceAnim)}
                        </p>
                        <p className="cs-label mt-1">
                          {summary.totalRaised > 0
                            ? `${Math.max(0, Math.round((summary.balance / summary.totalRaised) * 100))}% left`
                            : 'balance'}
                        </p>
                      </>
                    }
                  />
                  <dl className="grid gap-3 text-sm">
                    {[
                      { label: 'Income', value: formatCurrency(raisedAnim), dot: '#d4af37' },
                      { label: 'Expenses', value: formatCurrency(disbAnim), dot: '#a3192c' },
                      { label: 'Active fundraisers', value: String(Math.round(campAnim)), dot: 'rgba(255,255,255,0.25)' },
                    ].map((row) => (
                      <div key={row.label}>
                        <dt className="cs-legend">
                          <i style={{ background: row.dot }} />
                          {row.label}
                        </dt>
                        <dd className="mt-1 font-[family-name:var(--font-display)] text-base font-bold tabular-nums">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>

              <section className="cs-tile min-w-0 p-5 xl:col-span-8">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="cs-tile-title">Trend</p>
                    <p className="cs-tile-sub">Income and expenses per month</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="cs-legend">
                      <i style={{ background: '#d4af37' }} /> Income
                    </span>
                    <span className="cs-legend">
                      <i style={{ background: '#e0566b' }} /> Expenses
                    </span>
                  </div>
                </div>
                <FundsTrendChart monthlySeries={summary.monthlySeries} />
              </section>

              <section className="cs-tile flex flex-col p-5 xl:col-span-4">
                <div className="mb-4">
                  <p className="cs-tile-title">Income by source</p>
                  <p className="cs-tile-sub">Where the money came from</p>
                </div>
                <SourcesDonut sources={summary.sourcesByType} />
              </section>

              <section className="cs-tile flex flex-col p-5 xl:col-span-8">
                <div className="mb-4">
                  <p className="cs-tile-title">Expenses by category</p>
                  <p className="cs-tile-sub">Where the money went</p>
                </div>
                <CategoryBars categories={summary.disbursementsByCategory} />
              </section>

              <section className="cs-tile p-5 xl:col-span-8">
                <div className="mb-4">
                  <p className="cs-tile-title">Recent activity</p>
                  <p className="cs-tile-sub">Latest changes to the ledger</p>
                </div>
                {summary.activity.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-white/10 py-8 text-center text-sm text-white/50">No activity yet.</p>
                ) : (
                  <ul className="grid max-h-72 gap-2 overflow-y-auto pr-1">
                    {summary.activity.map((a) => (
                      <li key={a.id} className="cs-mini">
                        <span className="cs-avatar-sm uppercase">{a.action_type.slice(0, 2)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm leading-snug text-white/90">{a.message}</span>
                          <time className="block text-[11px] tabular-nums text-white/40" dateTime={a.created_at}>
                            {formatRelativeTime(a.created_at)}
                          </time>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="cs-tile flex flex-col p-5 xl:col-span-4">
                <div className="mb-4">
                  <p className="cs-tile-title">Quick actions</p>
                  <p className="cs-tile-sub">Record income or an expense</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    className="cs-stat cs-stat-gold border-0 text-left"
                    onClick={() => {
                      setTab('sources');
                      setSourceEdit(null);
                      setSourceModal(true);
                    }}
                  >
                    <ArrowDownRight className="h-6 w-6" />
                    <span>Add income</span>
                  </button>
                  <button
                    type="button"
                    className="cs-stat cs-stat-maroon border-0 text-left"
                    onClick={() => {
                      setTab('disbursements');
                      setDisEdit(null);
                      setDisModal(true);
                    }}
                  >
                    <ArrowUpRight className="h-6 w-6" />
                    <span>Add expense</span>
                  </button>
                  <Link href={`${ADMIN_BASE}/fundraisers?new=1`} className="cs-stat cs-stat-ghost">
                    <Plus className="h-6 w-6 text-[var(--cs-accent)]" />
                    <span>New fundraiser</span>
                  </Link>
                  <Link href={`${ADMIN_BASE}/orders`} className="cs-stat cs-stat-ghost">
                    <HandCoins className="h-6 w-6 text-[var(--cs-accent)]" />
                    <span>Review orders</span>
                  </Link>
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {tab === 'sources' && (
          <motion.section
            key="src"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 w-full flex-nowrap items-center gap-2 overflow-x-auto sm:overflow-visible">
                <input
                  type="search"
                  placeholder="Search income…"
                  value={srcSearch}
                  onChange={(e) => setSrcSearch(e.target.value)}
                  className={`${adminInputClass()} !w-auto min-w-[10rem] flex-1`}
                />
                <select
                  value={srcSort}
                  onChange={(e) => setSrcSort(e.target.value as 'date' | 'amount')}
                  className={`${adminInputClass()} !w-auto min-w-[11rem] shrink-0`}
                >
                  <option value="date">Sort by date</option>
                  <option value="amount">Sort by amount</option>
                </select>
                <select
                  value={srcOrder}
                  onChange={(e) => setSrcOrder(e.target.value as 'asc' | 'desc')}
                  className={`${adminInputClass()} !w-auto min-w-[9.5rem] shrink-0`}
                >
                  <option value="desc">Newest / largest first</option>
                  <option value="asc">Oldest / smallest first</option>
                </select>
                <select
                  value={srcTerm}
                  onChange={(e) => setSrcTerm(e.target.value)}
                  aria-label="Filter by term"
                  className={`${adminInputClass()} !w-auto min-w-[10rem] shrink-0`}
                >
                  <option value="all">All terms</option>
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                  <option value="none">No term</option>
                </select>
              </div>
              <AdminPrimaryButton
                type="button"
                onClick={() => {
                  setSourceEdit(null);
                  setSourceModal(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> Add
              </AdminPrimaryButton>
            </div>

            {filteredSources.length === 0 ? (
              <AdminEmptyState title="No income yet" description="Add donations, event proceeds, or contributions." />
            ) : (
              <ul className="space-y-2">
                {srcSlice.map((row) => (
                  <li
                    key={row.id}
                    className="border-gold/12 hover:border-gold/25 group flex flex-col gap-3 rounded-2xl border bg-black/25 px-4 py-3 transition hover:bg-white/[0.04] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground font-semibold">{row.title}</p>
                      <p className="text-foreground/55 mt-1 text-sm">
                        {fundSourceTypeLabel(row)} · {row.source_date}
                        {row.campaign_name ? ` · ${row.campaign_name}` : ''}
                      </p>
                      <span className="flex flex-wrap gap-2">
                        <TermChip term={termFor(terms, row.source_date)} />
                        {row.auto ? (
                          <span className="mt-2 inline-flex">
                            <StatusChip tone="muted">Auto from Orders</StatusChip>
                          </span>
                        ) : null}
                      </span>
                      {row.description ? (
                        <p className="text-foreground/45 mt-1 line-clamp-2 text-sm">{row.description}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-gold text-lg font-bold tabular-nums">{formatCurrency(num(row.amount))}</span>
                      {row.auto ? (
                        <Link
                          href={`${ADMIN_BASE}/orders${row.auto.campaignId ? `?drive=${row.auto.campaignId}` : ''}`}
                          className="cs-btn cs-btn-ghost cs-btn-sm"
                          title="Order rows come from paid orders. Change the order to change this row."
                        >
                          View orders
                        </Link>
                      ) : null}
                      {row.auto ? null : (
                        <button
                          type="button"
                          className="text-foreground/50 hover:text-gold rounded-lg p-2 transition"
                          onClick={() => {
                            setSourceEdit(row);
                            setSourceModal(true);
                          }}
                          aria-label="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {canDelete && !row.auto ? (
                        <button
                          type="button"
                          className="text-foreground/50 hover:text-rose-400 rounded-lg p-2 transition"
                          onClick={() => setDeleteTarget({ kind: 'source', id: row.id, title: row.title })}
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {filteredSources.length > PAGE ? (
              <AdminPagination page={srcPage} totalPages={srcPages} onPageChange={setSrcPage} />
            ) : null}
          </motion.section>
        )}

        {tab === 'disbursements' && (
          <motion.section
            key="dis"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 w-full flex-nowrap items-center gap-2 overflow-x-auto sm:overflow-visible">
                <input
                  type="search"
                  placeholder="Search expenses…"
                  value={disSearch}
                  onChange={(e) => setDisSearch(e.target.value)}
                  className={`${adminInputClass()} !w-auto min-w-[10rem] flex-1`}
                />
                <select
                  value={disSort}
                  onChange={(e) => setDisSort(e.target.value as 'date' | 'amount')}
                  className={`${adminInputClass()} !w-auto min-w-[11rem] shrink-0`}
                >
                  <option value="date">Sort by date</option>
                  <option value="amount">Sort by amount</option>
                </select>
                <select
                  value={disOrder}
                  onChange={(e) => setDisOrder(e.target.value as 'asc' | 'desc')}
                  className={`${adminInputClass()} !w-auto min-w-[9.5rem] shrink-0`}
                >
                  <option value="desc">Newest / largest first</option>
                  <option value="asc">Oldest / smallest first</option>
                </select>
                <select
                  value={disTerm}
                  onChange={(e) => setDisTerm(e.target.value)}
                  aria-label="Filter by term"
                  className={`${adminInputClass()} !w-auto min-w-[10rem] shrink-0`}
                >
                  <option value="all">All terms</option>
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                  <option value="none">No term</option>
                </select>
              </div>
              <AdminPrimaryButton
                type="button"
                onClick={() => {
                  setDisEdit(null);
                  setDisModal(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" /> Add
              </AdminPrimaryButton>
            </div>

            {filteredDis.length === 0 ? (
              <AdminEmptyState title="No expenses yet" description="Add chapter expenses with a category and purpose." />
            ) : (
              <ul className="space-y-2">
                {disSlice.map((row) => (
                  <li
                    key={row.id}
                    className={`border-gold/12 hover:border-gold/25 flex flex-col gap-3 rounded-2xl border border-l-4 bg-black/25 px-4 py-3 transition hover:bg-white/[0.04] sm:flex-row sm:items-center sm:justify-between ${categoryBorder(row.category)}`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground font-semibold">{row.title}</p>
                      <p className="text-foreground/55 mt-1 text-sm">
                        <span className="text-gold/90 font-medium">{row.category}</span> · {row.disbursement_date}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        <TermChip term={termFor(terms, row.disbursement_date)} />
                        {row.campaign_name ? <StatusChip tone="maroon">For {row.campaign_name}</StatusChip> : null}
                      </div>
                      {row.purpose ? (
                        <p className="text-foreground/45 mt-1 line-clamp-2 text-sm">{row.purpose}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-rose-300/95 text-lg font-bold tabular-nums">
                        {formatCurrency(num(row.amount))}
                      </span>
                      <button
                        type="button"
                        aria-label={`Edit expense ${row.title}`}
                        className="text-foreground/50 hover:text-gold rounded-lg p-2 focus-visible:ring-2 focus-visible:ring-gold/50"
                        onClick={() => {
                          setDisEdit(row);
                          setDisModal(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      {canDelete ? (
                        <button
                          type="button"
                          aria-label={`Delete expense ${row.title}`}
                          className="text-foreground/50 hover:text-rose-400 rounded-lg p-2 focus-visible:ring-2 focus-visible:ring-rose-400/50"
                          onClick={() => setDeleteTarget({ kind: 'dis', id: row.id, title: row.title })}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {filteredDis.length > PAGE ? (
              <AdminPagination page={disPage} totalPages={disPages} onPageChange={setDisPage} />
            ) : null}
          </motion.section>
        )}


        {tab === 'reports' && (
          <motion.section
            key="rep"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-foreground text-lg font-semibold">Reports &amp; insights</h3>
              <AdminPrimaryButton type="button" onClick={() => void downloadXlsx()}>
                <Download className="mr-2 h-4 w-4" /> Export Excel
              </AdminPrimaryButton>
            </div>

            <div className="border-gold/20 overflow-x-auto rounded-2xl border">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead className="bg-white/[0.04] text-foreground/60">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Month</th>
                    <th className="px-4 py-3 text-right font-semibold">Income</th>
                    <th className="px-4 py-3 text-right font-semibold">Expenses</th>
                    <th className="px-4 py-3 text-right font-semibold">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.monthlySeries.map((m) => {
                    const net = m.raised - m.disbursed;
                    return (
                      <tr key={m.month} className="border-gold/10 hover:bg-white/[0.03] border-t">
                        <td className="text-foreground px-4 py-2.5 tabular-nums">{m.month}</td>
                        <td className="text-emerald-300/95 px-4 py-2.5 text-right tabular-nums">{formatCurrency(m.raised)}</td>
                        <td className="text-rose-300/90 px-4 py-2.5 text-right tabular-nums">{formatCurrency(m.disbursed)}</td>
                        <td className="text-foreground/85 px-4 py-2.5 text-right font-medium tabular-nums">
                          {formatCurrency(net)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div>
              <h4 className="text-gold/90 mb-2 text-sm font-semibold">Fundraiser progress</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {campaigns.map((c) => {
                  const goal = num(c.goal_amount);
                  const raised = num(c.raised);
                  const spent = num(c.expenses);
                  const pct = goal > 0 ? Math.round((raised / goal) * 100) : 0;
                  return (
                    <div
                      key={c.id}
                      className="border-gold/15 rounded-xl border bg-black/20 px-3 py-2 text-sm"
                    >
                      <p className="text-foreground font-medium">{c.name}</p>
                      <p className="text-foreground/55 mt-1">
                        {formatCurrency(raised)} raised{goal > 0 ? ` of ${formatCurrency(goal)} (${pct}%)` : ''}
                      </p>
                      {spent > 0 ? (
                        <p className="mt-0.5 text-xs text-foreground/45">
                          {formatCurrency(spent)} expenses ·{' '}
                          <span className={raised - spent >= 0 ? 'text-emerald-300/90' : 'text-rose-300/90'}>
                            {formatCurrency(raised - spent)} net
                          </span>
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <FundSourceModal
        key={`source-${sourceEdit?.id ?? 'new'}-${sourceModal ? 'open' : 'closed'}`}
        open={sourceModal}
        onClose={() => {
          setSourceModal(false);
          setSourceEdit(null);
        }}
        initial={sourceEdit}
        campaigns={campaigns}
        saving={saving}
        onSave={async (payload) => {
          setSaving(true);
          try {
            const path =
              sourceEdit != null
                ? `/api/admin/funds/sources/${sourceEdit.id}`
                : '/api/admin/funds/sources';
            const r = await fetch(path, {
              method: sourceEdit != null ? 'PUT' : 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            if (!r.ok) {
              const j = await r.json().catch(() => ({}));
              throw new Error(j.error || 'Save failed');
            }
            setSourceModal(false);
            setSourceEdit(null);
            await refresh();
            toast('success', sourceEdit ? 'Income updated.' : 'Income added.');
          } catch (e) {
            toast('error', e instanceof Error ? e.message : 'Save failed');
          } finally {
            setSaving(false);
          }
        }}
      />

      <DisbursementModal
        key={`dis-${disEdit?.id ?? 'new'}-${disModal ? 'open' : 'closed'}`}
        open={disModal}
        onClose={() => {
          setDisModal(false);
          setDisEdit(null);
        }}
        initial={disEdit}
        campaigns={campaigns}
        saving={saving}
        onSave={async (payload) => {
          setSaving(true);
          try {
            const path =
              disEdit != null
                ? `/api/admin/funds/disbursements/${disEdit.id}`
                : '/api/admin/funds/disbursements';
            const r = await fetch(path, {
              method: disEdit != null ? 'PUT' : 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            if (!r.ok) {
              const j = await r.json().catch(() => ({}));
              throw new Error(j.error || 'Save failed');
            }
            setDisModal(false);
            setDisEdit(null);
            await refresh();
            toast('success', disEdit ? 'Expense updated.' : 'Expense added.');
          } catch (e) {
            toast('error', e instanceof Error ? e.message : 'Save failed');
          } finally {
            setSaving(false);
          }
        }}
      />

      <ConfirmModal
        open={deleteTarget != null}
        onClose={() => setDeleteTarget(null)}
        title="Delete this record?"
        message={deleteTarget ? `Remove “${deleteTarget.title}”? This cannot be undone.` : ''}
        loading={deleteLoading}
        danger
        onConfirm={runDelete}
      />
    </div>
  );
}

function FundSourceModal({
  open,
  onClose,
  initial,
  campaigns,
  saving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: FundSourceRow | null;
  campaigns: CampaignRow[];
  saving: boolean;
  onSave: (p: Record<string, unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title || '');
  const [amount, setAmount] = useState(initial != null ? String(initial.amount) : '');
  const [sourceType, setSourceType] = useState(initial?.source_type || 'donations');
  const [sourceDate, setSourceDate] = useState(initial?.source_date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState(initial?.description || '');
  const [campaignId, setCampaignId] = useState(initial?.campaign_id != null ? String(initial.campaign_id) : '');
  // Kept only so older "Other — …" rows keep their label; the Title now describes the income.
  const [otherSpecify, setOtherSpecify] = useState(initial?.source_specify?.trim() || '');
  // Product sales get their income from paid orders automatically, so only donation fundraisers are offered
  // (plus whatever an older row is already linked to, so editing does not drop the link).
  const linkable = campaigns.filter(
    (c) => c.campaign_type !== 'sale' || (initial?.campaign_id != null && c.id === initial.campaign_id),
  );

  return (
    <DashboardModal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit income' : 'Add income'}
      description="Money the chapter received, such as donations or event proceeds."
      size="lg"
      footer={
        <>
          <AdminGhostButton type="button" onClick={onClose} disabled={saving}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton
            type="button"
            loading={saving}
            onClick={() =>
              void onSave({
                title,
                amount,
                source_type: sourceType,
                source_specify: sourceType === 'other' ? otherSpecify : null,
                source_date: sourceDate,
                description,
                campaign_id: campaignId === '' ? null : Number(campaignId),
              })
            }
          >
            Save
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Title" htmlFor="fund-src-title">
          <input
            id="fund-src-title"
            className={adminInputClass()}
            value={title}
            placeholder="e.g. Alumni donation, Car wash proceeds"
            onChange={(e) => setTitle(e.target.value)}
          />
        </AdminField>
        <AdminField label="Amount" htmlFor="fund-src-amount">
          <input id="fund-src-amount" className={adminInputClass()} type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </AdminField>
        <AdminField label="Source type" htmlFor="fund-src-type">
          <select
            id="fund-src-type"
            className={adminInputClass()}
            value={sourceType}
            onChange={(e) => {
              const v = e.target.value;
              setSourceType(v);
              if (v !== 'other') setOtherSpecify('');
            }}
          >
            {SOURCE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </AdminField>
        <AdminField label="Date" htmlFor="fund-src-date">
          <input id="fund-src-date" className={adminInputClass()} type="date" value={sourceDate} onChange={(e) => setSourceDate(e.target.value)} />
        </AdminField>
        {linkable.length ? (
          <AdminField label="For a donation fundraiser? (optional)" htmlFor="fund-src-campaign" className="sm:col-span-2">
            <select id="fund-src-campaign" className={adminInputClass()} value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              <option value="">— No —</option>
              {linkable.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </AdminField>
        ) : null}
        <AdminField label="Notes (optional)" htmlFor="fund-src-desc" className="sm:col-span-2">
          <textarea id="fund-src-desc" className={`${adminInputClass()} min-h-[88px]`} value={description} onChange={(e) => setDescription(e.target.value)} />
        </AdminField>
      </div>
    </DashboardModal>
  );
}

function DisbursementModal({
  open,
  onClose,
  initial,
  campaigns,
  saving,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: DisbursementRow | null;
  campaigns: CampaignRow[];
  saving: boolean;
  onSave: (p: Record<string, unknown>) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title || '');
  const [amount, setAmount] = useState(initial != null ? String(initial.amount) : '');
  const [category, setCategory] = useState(initial?.category || '');
  const [date, setDate] = useState(initial?.disbursement_date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
  const [purpose, setPurpose] = useState(initial?.purpose || '');
  const [campaignId, setCampaignId] = useState(initial?.campaign_id != null ? String(initial.campaign_id) : '');

  return (
    <DashboardModal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit expense' : 'Add expense'}
      description="Money the chapter spent. Pick a category so reports group it correctly."
      size="lg"
      footer={
        <>
          <AdminGhostButton type="button" onClick={onClose} disabled={saving}>
            Cancel
          </AdminGhostButton>
          <AdminPrimaryButton
            type="button"
            loading={saving}
            onClick={() =>
              void onSave({
                title,
                amount,
                category,
                disbursement_date: date,
                purpose,
                campaign_id: campaignId === '' ? null : Number(campaignId),
              })
            }
          >
            Save
          </AdminPrimaryButton>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField label="Title" htmlFor="fund-dis-title">
          <input id="fund-dis-title" className={adminInputClass()} value={title} onChange={(e) => setTitle(e.target.value)} />
        </AdminField>
        <AdminField label="Amount" htmlFor="fund-dis-amount">
          <input id="fund-dis-amount" className={adminInputClass()} type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </AdminField>
        <AdminField label="Category" htmlFor="fund-dis-cat">
          <input
            id="fund-dis-cat"
            className={adminInputClass()}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. Events, Supplies, Charity"
          />
        </AdminField>
        <AdminField label="Date" htmlFor="fund-dis-date">
          <input id="fund-dis-date" className={adminInputClass()} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </AdminField>
        {campaigns.length ? (
          <AdminField label="For a fundraiser? (optional)" htmlFor="fund-dis-campaign" className="sm:col-span-2">
            <select id="fund-dis-campaign" className={adminInputClass()} value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              <option value="">— No, a general chapter expense —</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </AdminField>
        ) : null}
        <AdminField label="Notes (optional)" htmlFor="fund-dis-purpose" className="sm:col-span-2">
          <textarea id="fund-dis-purpose" className={`${adminInputClass()} min-h-[88px]`} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
        </AdminField>
      </div>
    </DashboardModal>
  );
}
