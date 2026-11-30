import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

/** How long an admin login lasts (matches the cookie's maxAge). */
export const ADMIN_SESSION_SECONDS = 60 * 60 * 24;

function secret(): string {
  const value = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!value || value.length < 32) {
    throw new Error('ADMIN_SESSION_SECRET is missing or shorter than 32 characters.');
  }
  return value;
}

function sign(payload: string) {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

/**
 * Signed `admin_session` cookie value: `<adminId>.<expiresAtSeconds>.<signature>`.
 * The signature proves the server issued it, so the id cannot be changed or forged.
 */
export function createSessionValue(adminId: number): string {
  const payload = `${adminId}.${Math.floor(Date.now() / 1000) + ADMIN_SESSION_SECONDS}`;
  return `${payload}.${sign(payload)}`;
}

/** The admin id inside a valid, unexpired session cookie; null for anything else (including old unsigned cookies). */
export function readSessionAdminId(value: string | undefined | null): number | null {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, expires, signature] = parts;
  if (!/^\d+$/.test(id) || !/^\d+$/.test(expires)) return null;

  let expected: string;
  try {
    expected = sign(`${id}.${expires}`);
  } catch {
    return null; // no secret configured: treat every session as invalid
  }
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(expires) * 1000 < Date.now()) return null;
  return Number(id);
}
