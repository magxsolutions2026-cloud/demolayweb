import 'server-only';

import fs from 'node:fs';
import path from 'node:path';

export const BRAND_TITLE = 'T. De Leon Chapter, Order of DeMolay';
export const BRAND_SPONSOR = 'Sponsored by: Isabela Masonic Lodge No. 60 of Free and Accepted Masons';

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

/** Public https site URL, when set. Logos then load from the site instead of being attached. */
function publicSiteUrl() {
  const raw = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/$/, '');
  return /^https:\/\//.test(raw) && !/localhost|127\.0\.0\.1/.test(raw) ? raw : null;
}

function logoSrc(file: string, cid: string) {
  const base = publicSiteUrl();
  return base ? `${base}/${file}` : `cid:${cid}`;
}

/** Inline (cid) logo attachments for emailHeaderHtml(); empty when logos load from the public site. */
export function emailLogoAttachments() {
  if (publicSiteUrl()) return [];
  const logos = brandLogos();
  return [
    { filename: DEMOLAY_LOGO, content: logos.demolay, contentType: 'image/png', cid: 'demolay-logo' },
    { filename: LODGE_LOGO, content: logos.lodge, contentType: 'image/jpeg', cid: 'lodge-logo' },
  ];
}

/** Maroon letterhead with both logos, for the top of every chapter email. */
export function emailHeaderHtml(subtitle?: string) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#730e1b;border-radius:12px 12px 0 0;font-family:Arial,sans-serif">
    <tr>
      <td width="64" style="padding:16px 0 16px 16px;vertical-align:middle"><img src="${logoSrc(DEMOLAY_LOGO, 'demolay-logo')}" alt="DeMolay" width="56" height="56" style="display:block;border-radius:50%" /></td>
      <td style="padding:16px 8px;text-align:center;vertical-align:middle">
        <div style="font-size:17px;font-weight:bold;color:#ffffff">${BRAND_TITLE}</div>
        <div style="font-size:11px;color:#d4af37;margin-top:4px">${BRAND_SPONSOR}</div>
        ${subtitle ? `<div style="font-size:13px;color:#ffffff;margin-top:8px">${subtitle}</div>` : ''}
      </td>
      <td width="64" style="padding:16px 16px 16px 0;vertical-align:middle"><img src="${logoSrc(LODGE_LOGO, 'lodge-logo')}" alt="Isabela Masonic Lodge No. 60" width="56" height="56" style="display:block;border-radius:50%" /></td>
    </tr>
  </table>`;
}
