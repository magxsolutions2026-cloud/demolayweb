'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Cloudflare Turnstile bot check for public forms. Off (renders nothing, never blocks) until
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; the server checks the token with TURNSTILE_SECRET_KEY
 * (lib/turnstile.ts). Each token works once, so call `reset()` after every submit.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const TURNSTILE_ON = Boolean(SITE_KEY);

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('Turnstile failed to load'));
    };
    document.head.append(s);
  });
  return scriptPromise;
}

function TurnstileWidget({ onToken, onError }: { onToken: (token: string | null) => void; onError: (failed: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef({ onToken, onError });
  useEffect(() => {
    cb.current = { onToken, onError };
  });

  useEffect(() => {
    if (!SITE_KEY) return;
    let id: string | undefined;
    let gone = false;
    loadScript()
      .then(() => {
        if (gone || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          theme: 'auto',
          size: 'flexible',
          callback: (token: string) => {
            cb.current.onError(false);
            cb.current.onToken(token);
          },
          'expired-callback': () => cb.current.onToken(null),
          'error-callback': () => {
            cb.current.onToken(null);
            cb.current.onError(true);
          },
        });
      })
      .catch(() => cb.current.onError(true));
    return () => {
      gone = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, []);

  return <div ref={ref} className="min-h-[65px] w-full" />;
}

/**
 * `widget` goes inside the form; send `token` as `turnstileToken`; keep the submit button disabled
 * until `ready`; call `reset()` after each submit (success or failure) to get a fresh token.
 */
export function useTurnstile() {
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const reset = useCallback(() => {
    setToken(null);
    setRound((n) => n + 1);
  }, []);

  const widget = TURNSTILE_ON ? (
    <div className="grid gap-1">
      <TurnstileWidget key={round} onToken={setToken} onError={setFailed} />
      {failed ? <p className="text-xs text-rose-300">The bot check could not load. Refresh the page or try another browser.</p> : null}
    </div>
  ) : null;

  return { token, widget, reset, ready: !TURNSTILE_ON || Boolean(token) };
}
