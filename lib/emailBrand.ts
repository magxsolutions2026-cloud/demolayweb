import 'server-only';

import fs from 'node:fs';
import path from 'node:path';

import { BRAND_SPONSOR, BRAND_TITLE } from '@/lib/brand';

export { BRAND_SPONSOR, BRAND_TITLE };

const DEMOLAY_LOGO = 'icon-192.png';
const LODGE_LOGO = 'isabela-masonic-lodge-60-logo.jpg';

let cached: { demolay: Buffer; lodge: Buffer } | null = null;

/** Both letterhead logos, read once from /public. */
export function brandLogos() {
  if (!cached) {
    const dir = path.join(process.cwd(), 'public');
    cached = {
      demolay: fs.readFileSync(path.join(dir, DEMOLAY_LOGO)),
      lodge: fs.readFileSync(path.join(dir, LODGE_LOGO)),
    };
  }
  return cached;
}

/** Maroon letterhead, for the top of every chapter email. */
export function emailHeaderHtml(subtitle?: string) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#730e1b;border-radius:12px 12px 0 0;font-family:Arial,sans-serif">
    <tr>
      <td style="padding:16px;text-align:center;vertical-align:middle">
        <div style="font-size:17px;font-weight:bold;color:#ffffff">${BRAND_TITLE}</div>
        <div style="font-size:11px;color:#d4af37;margin-top:4px">${BRAND_SPONSOR}</div>
        ${subtitle ? `<div style="font-size:13px;color:#ffffff;margin-top:8px">${subtitle}</div>` : ''}
      </td>
    </tr>
  </table>`;
}
