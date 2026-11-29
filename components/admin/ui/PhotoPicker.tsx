'use client';

import { ImagePlus } from 'lucide-react';
import { useState } from 'react';
import { uploadAdminFile } from '@/components/admin/AdminDataProvider';
import { useAdminToast } from '@/components/admin/ToastContext';

/** Upload, reorder (set cover) and remove photos. The first photo is the cover. */
export function PhotoPicker({
  value,
  onChange,
  max = 6,
  label = 'Photos',
  compact,
  onBusyChange,
}: {
  value: string[];
  onChange: (next: string[] | ((prev: string[]) => string[])) => void;
  max?: number;
  label?: string;
  compact?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { toast } = useAdminToast();
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const uploading = progress.total > 0;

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
        onChange((prev) => (prev.includes(url) ? prev : [...prev, url].slice(0, max)));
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
          <div key={url} className="group relative overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
            <div className="aspect-square bg-cover bg-center" style={{ backgroundImage: `url(${url})` }} />
            {index === 0 ? <span className="cs-chip absolute left-1.5 top-1.5 !h-5 !px-1.5">Cover</span> : null}
            <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-5 sm:opacity-0 sm:group-hover:opacity-100">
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
                onClick={() => onChange((prev) => prev.filter((u) => u !== url))}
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
    </div>
  );
}
