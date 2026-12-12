import 'server-only';

import { clientIp } from '@/lib/rateLimit';

/** The message forms show when the bot check fails. */
export const TURNSTILE_FAILED = 'Please complete the bot check and try again.';

/**
 * Checks a Cloudflare Turnstile token with Cloudflare. Returns true when the check passes, or when
 * TURNSTILE_SECRET_KEY is not set (the check is off until both Turnstile keys are added in Vercel).
 */
export async function verifyTurnstile(request: Request, token: unknown): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;
  const response = typeof token === 'string' ? token.trim() : '';
  if (!response || response.length > 2048) return false;

  const body = new URLSearchParams({ secret, response });
  const ip = clientIp(request);
  if (ip !== 'unknown') body.set('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) console.warn('[turnstile] rejected:', data['error-codes']?.join(', '));
    return data.success === true;
  } catch (err) {
    console.error('[turnstile] verify failed:', err instanceof Error ? err.message : err);
    return false;
  }
}
