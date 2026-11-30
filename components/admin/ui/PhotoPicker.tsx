'use client';

import { Crop, ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { uploadAdminFile } from '@/components/admin/AdminDataProvider';
import { useAdminToast } from '@/components/admin/ToastContext';
import {
  DEFAULT_FRAMING,
  framedBackgroundStyle,
  framedImageStyles,
  parseFramedImage,
  withFraming,
  type ImageFraming,
} from '@/lib/imageFraming';

const sliders = [
  { key: 'x', label: 'Horizontal', min: 0, max: 100 },
  { key: 'y', label: 'Vertical', min: 0, max: 100 },
  { key: 'zoom', label: 'Zoom', min: 100, max: 200 },
] as const;

/** Focal point + zoom editor for one photo; the preview matches the public square crop. */
function FramingEditor({ url, onChange, onDone }: { url: string; onChange: (next: string) => void; onDone: () => void }) {
  const { framing } = parseFramedImage(url);
  const styles = framedImageStyles(url);
  const set = (patch: Partial<ImageFraming>) => onChange(withFraming(url, { ...framing, ...patch }));
  const pct = (v: number) => Math.min(100, Math.max(0, v));

  return (
    <div className="mt-3 grid gap-4 rounded-2xl bg-black/30 p-4 shadow-[inset_0_0_0_1px_var(--cs-edge)]">
      <div>
        <p className="cs-label mb-2">Preview · click to set focus</p>
        <div
          role="img"
          aria-label="Photo preview; click to set the focal point"
          className="relative aspect-square w-full max-w-[240px] cursor-crosshair overflow-hidden rounded-xl bg-black/40 shadow-[inset_0_0_0_1px_rgba(212,175,55,0.26)]"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            set({
              x: pct(((e.clientX - rect.left) / rect.width) * 100),
              y: pct(((e.clientY - rect.top) / rect.height) * 100),
            });
          }}
        >
          <div className="pointer-events-none absolute inset-0" style={styles.wrapper}>
            {/* eslint-disable-next-line @next/next/no-img-element -- remote storage URL */}
            <img src={styles.src} alt="" className="h-full w-full object-cover" style={styles.img} />
          </div>
          <span
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gold bg-black/40"
            style={{ left: `${framing.x}%`, top: `${framing.y}%` }}
          />
        </div>
      </div>
      <div className="grid content-start gap-3">
        {sliders.map((s) => (
          <label key={s.key} className="block text-xs text-white/70">
            <span className="cs-label flex justify-between">
              <span>{s.label}</span>
              <span>{s.key === 'zoom' && framing.zoom === 100 ? 'Cover' : `${framing[s.key]}%`}</span>
            </span>
            <input
              type="range"
              className="mt-2 w-full accent-[#d4af37]"
              min={s.min}
              max={s.max}
              value={framing[s.key]}
              onChange={(e) => set({ [s.key]: Number(e.target.value) })}
            />
          </label>
        ))}
        <div className="flex gap-2">
          <button type="button" className="cs-btn cs-btn-ghost cs-btn-sm" onClick={() => onChange(withFraming(url, DEFAULT_FRAMING))}>
            Reset framing
          </button>
          <button type="button" className="cs-btn cs-btn-ok cs-btn-sm" onClick={onDone}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Upload, reorder (set cover) and remove photos. The first photo is the cover.
 * With `framing`, each photo also gets an Adjust button to set its focal point and zoom.
 */
export function PhotoPicker({
  value,
  onChange,
  max = 6,
  label = 'Photos',
  compact,
  framing,
  onBusyChange,
}: {
  value: string[];
  onChange: (next: string[] | ((prev: string[]) => string[])) => void;
  max?: number;
  label?: string;
  compact?: boolean;
  framing?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { toast } = useAdminToast();
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const uploading = progress.total > 0;
  /** Base URL (without framing) of the photo being adjusted. */
  const [editing, setEditing] = useState<string | null>(null);
  const baseOf = (u: string) => parseFramedImage(u).src;
  const editingUrl = editing ? value.find((u) => baseOf(u) === editing) ?? null : null;

  const upload = async (files: FileList | null) => {
    const picked = Array.from(files ?? []);
    const slots = Math.max(0, max - value.length);
    if (!picked.length) return;
    if (!slots) {
      toast('error', `Up to ${max} photos only.`);
      return;
    }
    const queue = picked.slice(0, slots);
    onBusyChange?.(true);
    try {
      for (const [index, file] of queue.entries()) {
        setProgress({ current: index + 1, total: queue.length });
        const url = await uploadAdminFile(file);
        onChange((prev) => (prev.some((u) => baseOf(u) === url) ? prev : [...prev, url].slice(0, max)));
      }
    } catch (e) {
      toast('error', `Upload failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProgress({ current: 0, total: 0 });
      onBusyChange?.(false);
    }
  };

  const grid = compact ? 'grid-cols-4 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="cs-label">
          {label} · {value.length}/{max}
        </span>
        {uploading ? (
          <span className="cs-label !text-gold">
            Uploading {progress.current} of {progress.total}…
          </span>
        ) : null}
      </div>
      <div className={`grid gap-2.5 ${grid}`}>
        {value.map((url, index) => (
          <div
            key={baseOf(url)}
            className={`group relative overflow-hidden rounded-xl ${
              editing === baseOf(url) ? 'shadow-[inset_0_0_0_2px_var(--cs-accent,#d4af37)]' : 'shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
            }`}
          >
            <div className="aspect-square" style={framedBackgroundStyle(url)} />
            {index === 0 ? <span className="cs-chip absolute left-1.5 top-1.5 !h-5 !px-1.5">Cover</span> : null}
            <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-5 sm:opacity-0 sm:group-hover:opacity-100">
              {framing ? (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-1 text-[10px] text-white/85"
                  onClick={() => setEditing((cur) => (cur === baseOf(url) ? null : baseOf(url)))}
                >
                  <Crop className="h-3 w-3" /> Adjust
                </button>
              ) : null}
              {index !== 0 ? (
                <button
                  type="button"
                  className="rounded-full bg-black/60 px-2 py-1 text-[10px] text-gold"
                  onClick={() => onChange((prev) => [url, ...prev.filter((u) => u !== url)])}
                >
                  Cover
                </button>
              ) : null}
              <button
                type="button"
                className="rounded-full bg-black/60 px-2 py-1 text-[10px] text-rose-300"
                onClick={() => {
                  if (editing === baseOf(url)) setEditing(null);
                  onChange((prev) => prev.filter((u) => u !== url));
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ))}
        {value.length < max ? (
          <label
            className={`grid aspect-square cursor-pointer place-items-center rounded-xl border border-dashed border-gold/30 text-center text-[11px] text-white/55 transition hover:border-gold/60 hover:bg-gold/[0.05] ${
              uploading ? 'pointer-events-none opacity-50' : ''
            }`}
          >
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="sr-only"
              disabled={uploading}
              onChange={(e) => {
                void upload(e.currentTarget.files);
                e.currentTarget.value = '';
              }}
            />
            <span className="grid justify-items-center gap-1">
              <ImagePlus className="h-5 w-5 text-gold/70" />
              Add
            </span>
          </label>
        ) : null}
      </div>
      {framing && editingUrl ? (
        <FramingEditor
          url={editingUrl}
          onChange={(next) => onChange((prev) => prev.map((u) => (baseOf(u) === editing ? next : u)))}
          onDone={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
