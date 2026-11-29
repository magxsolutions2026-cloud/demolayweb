'use client';

import { useSyncExternalStore } from 'react';

const TICK = 30_000;
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, TICK);
  return () => clearInterval(id);
};
// Snapshot is the current 30-second bucket, so it stays stable between renders.
const getSnapshot = () => Math.floor(Date.now() / TICK) * TICK;
const getServerSnapshot = () => null;

/** Live "3d 04h 12m left" until the end of `endDate` (Manila time). Renders nothing on the server. */
export default function Countdown({ endDate, className = '' }: { endDate: string; className?: string }) {
  const now = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (now == null) return null;

  const end = new Date(`${endDate.slice(0, 10)}T23:59:59+08:00`).getTime();
  const left = end - now;
  if (left <= 0) return <span className={className}>Orders closed</span>;

  const d = Math.floor(left / 864e5);
  const h = Math.floor((left % 864e5) / 36e5);
  const m = Math.floor((left % 36e5) / 6e4);
  return (
    <span className={className}>
      {d > 0 ? `${d}d ` : ''}
      {String(h).padStart(2, '0')}h {String(m).padStart(2, '0')}m left
    </span>
  );
}
