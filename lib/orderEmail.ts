import 'server-only';

import nodemailer from 'nodemailer';

import { emailHeaderHtml } from '@/lib/emailBrand';
import { cleanEmail, cleanText } from '@/lib/validation';

const DEFAULT_CHAPTER_EMAIL = 'tdlpscdemolay@gmail.com';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function getTransport() {
  const host = cleanText(process.env.SMTP_HOST, 255) || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 465;
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure = secureEnv ? ['1', 'true', 'yes', 'on'].includes(secureEnv) : port === 465;
  const user = cleanEmail(process.env.SMTP_USER || DEFAULT_CHAPTER_EMAIL, 255);
  const pass = String(process.env.SMTP_PASS ?? '').replace(/\s+/g, '');
  if (!user || !pass) return null;

  const replyTo = cleanEmail(process.env.NEWSLETTER_REPLY_TO || user, 255);
  const from =
    cleanText(process.env.ORDER_FROM, 255) ||
    cleanText(process.env.NEWSLETTER_FROM, 255) ||
    `T. De Leon Chapter 47 <${user}>`;

  return { transporter: nodemailer.createTransport({ host, port, secure, auth: { user, pass } }), from, replyTo };
}

export type OrderUpdateKind = 'paid' | 'ready' | 'update';

const UPDATE_COPY: Record<OrderUpdateKind, { kicker: string; subject: string; body: string }> = {
  paid: {
    kicker: 'Payment received',
    subject: 'Payment received',
    body: 'We received your payment. Your order is now being prepared, and we will email you again as soon as it is ready to claim.',
  },
  ready: {
    kicker: 'Ready to claim',
    subject: 'Your order is ready to claim',
    body: 'Good news: your order is ready! Please show your reference code when you claim it.',
  },
  update: {
    kicker: 'Order update',
    subject: 'Update on your order',
    body: 'Here is an update about your order.',
  },
};

/** Status emails sent when admins mark orders paid / ready, or send a custom update. Never throws. */
export async function sendOrderUpdateEmail(input: {
  to: string;
  buyerName: string;
  referenceCode: string;
  campaignName: string;
  kind: OrderUpdateKind;
  message?: string | null;
}): Promise<boolean> {
  const config = getTransport();
  if (!config) return false;

  const copy = UPDATE_COPY[input.kind];
  const name = cleanText(input.buyerName, 255) || 'Brother';
  const message = cleanText(input.message, 2000);

  const text = [
    `Hello ${name},`,
    '',
    copy.body,
    ...(message ? ['', message] : []),
    '',
    `Order: ${input.referenceCode} (${input.campaignName})`,
    '',
    'T. De Leon Chapter 47, Order of DeMolay',
  ].join('\n');

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
    ${emailHeaderHtml()}
    <div style="border:1px solid #eee;border-top:0;padding:24px 24px 0">
      <div style="font-size:12px;letter-spacing:2px;color:#730e1b;text-transform:uppercase;font-weight:bold">${copy.kicker}</div>
      <div style="font-size:18px;font-weight:bold;margin-top:4px">${escapeHtml(input.campaignName)}</div>
    </div>
    <div style="border:1px solid #eee;border-top:0;padding:8px 24px 24px;border-radius:0 0 12px 12px">
      <p>Hello ${escapeHtml(name)},</p>
      <p>${copy.body}</p>
      ${message ? `<p style="background:#faf6e8;border-left:3px solid #d4af37;padding:12px;white-space:pre-line">${escapeHtml(message)}</p>` : ''}
      <p style="margin:16px 0 4px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:1px">Reference code</p>
      <p style="margin:0;font-size:22px;font-weight:bold;letter-spacing:2px;color:#730e1b">${escapeHtml(input.referenceCode)}</p>
      <p style="font-size:12px;color:#888;margin-top:20px">T. De Leon Chapter 47, Order of DeMolay</p>
    </div>
  </div>`;

  try {
    await config.transporter.sendMail({
      from: config.from,
      replyTo: config.replyTo,
      to: input.to,
      subject: `${copy.subject} — ${input.referenceCode}`,
      text,
      html,
    });
    return true;
  } catch (error) {
    console.error('[orderEmail] Failed to send update', error);
    return false;
  }
}

export type ConclaveEmailKind = 'registered' | 'paid';

/** Conclave sign-up confirmation and payment receipt. Never throws. */
export async function sendConclaveEmail(input: {
  to: string;
  name: string;
  conclaveName: string;
  referenceCode: string;
  kind: ConclaveEmailKind;
  delegates?: string[];
  total?: number;
}): Promise<boolean> {
  const config = getTransport();
  if (!config) return false;

  const name = cleanText(input.name, 255) || 'Brother';
  const kicker = input.kind === 'paid' ? 'Payment received' : 'Registration received';
  const body =
    input.kind === 'paid'
      ? 'We received your chapter’s conclave payment. Your delegates are confirmed. Please show your reference code at the registration desk.'
      : 'Thank you for registering your chapter. Please pay using the details on the registration page, then send your proof of payment there. Keep your reference code.';
  const delegates = (input.delegates ?? []).map((d) => cleanText(d, 255)).filter(Boolean);
  const total = typeof input.total === 'number' ? `PHP ${input.total.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : '';

  const text = [
    `Hello ${name},`,
    '',
    body,
    '',
    `Conclave: ${input.conclaveName}`,
    `Reference: ${input.referenceCode}`,
    ...(delegates.length ? ['', 'Delegates:', ...delegates.map((d) => `- ${d}`)] : []),
    ...(total ? ['', `Total: ${total}`] : []),
    '',
    'T. De Leon Chapter 47, Order of DeMolay',
  ].join('\n');

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
    ${emailHeaderHtml()}
    <div style="border:1px solid #eee;border-top:0;padding:24px 24px 0">
      <div style="font-size:12px;letter-spacing:2px;color:#730e1b;text-transform:uppercase;font-weight:bold">${kicker}</div>
      <div style="font-size:18px;font-weight:bold;margin-top:4px">${escapeHtml(input.conclaveName)}</div>
    </div>
    <div style="border:1px solid #eee;border-top:0;padding:8px 24px 24px;border-radius:0 0 12px 12px">
      <p>Hello ${escapeHtml(name)},</p>
      <p>${body}</p>
      ${delegates.length ? `<p style="margin:16px 0 4px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:1px">Delegates</p><ul style="margin:0;padding-left:18px">${delegates.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul>` : ''}
      ${total ? `<p style="margin-top:12px"><b>Total:</b> ${escapeHtml(total)}</p>` : ''}
      <p style="margin:16px 0 4px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:1px">Reference code</p>
      <p style="margin:0;font-size:22px;font-weight:bold;letter-spacing:2px;color:#730e1b">${escapeHtml(input.referenceCode)}</p>
      <p style="font-size:12px;color:#888;margin-top:20px">T. De Leon Chapter 47, Order of DeMolay</p>
    </div>
  </div>`;

  try {
    await config.transporter.sendMail({
      from: config.from,
      replyTo: config.replyTo,
      to: input.to,
      subject: `${kicker} — ${input.conclaveName} (${input.referenceCode})`,
      text,
      html,
    });
    return true;
  } catch (error) {
    console.error('[orderEmail] Failed to send conclave email', error);
    return false;
  }
}
