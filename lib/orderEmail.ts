import 'server-only';

import nodemailer from 'nodemailer';

import { cleanEmail, cleanText } from '@/lib/validation';

const DEFAULT_CHAPTER_EMAIL = 'tdeleonchapter47@gmail.com';

export type OrderEmailItem = {
  product_name: string;
  option_label?: string | null;
  option_value: string | null;
  quantity: number;
  line_total: number;
};

export type OrderEmail = {
  to: string;
  buyerName: string;
  chapter?: string | null;
  campaignName: string;
  campaignUrl: string;
  referenceCode: string;
  items: OrderEmailItem[];
  total: number;
  paymentMethods?: { label: string; account_name: string | null; account_number: string | null; qr_url: string | null }[];
};

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

/** Sends the buyer their order receipt. Never throws: the order is already saved. */
export async function sendOrderConfirmationEmail(order: OrderEmail): Promise<boolean> {
  const config = getTransport();
  if (!config) {
    console.warn('[orderEmail] SMTP_USER/SMTP_PASS not set; skipping confirmation email.');
    return false;
  }

  const name = cleanText(order.buyerName, 255) || 'Brother';
  const lines = order.items.map((item) => {
    const option = item.option_value ? ` (${item.option_label ? `${item.option_label}: ` : ''}${item.option_value})` : '';
    return { text: `${item.quantity} × ${item.product_name}${option}`, total: peso(item.line_total) };
  });

  const text = [
    `Hello ${name},`,
    '',
    `Thank you for supporting ${order.campaignName}! We received your order.`,
    '',
    `Reference code: ${order.referenceCode}`,
    ...(order.chapter ? [`Chapter: ${order.chapter}`] : []),
    '',
    ...lines.map((l) => `- ${l.text} — ${l.total}`),
    `Total: ${peso(order.total)}`,
    '',
    ...(order.paymentMethods?.length
      ? [
          `Next step: pay ${peso(order.total)} using any of these, with ${order.referenceCode} in the message:`,
          ...order.paymentMethods.map(
            (m) => `- ${m.label}: ${[m.account_name, m.account_number].filter(Boolean).join(' · ')}${m.qr_url ? ` (QR: ${m.qr_url})` : ''}`,
          ),
        ]
      : ['Next step: pay any chapter officer (cash or GCash) and show your reference code.']),
    'We will let you know when your order is ready to claim.',
    'Already paid? Reply to this email with your receipt screenshot.',
    '',
    `Drive page: ${order.campaignUrl}`,
    '',
    'T. De Leon Chapter 47, Order of DeMolay',
  ].join('\n');

  const rows = lines
    .map(
      (l) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${escapeHtml(l.text)}</td>` +
        `<td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${l.total}</td></tr>`,
    )
    .join('');

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#111">
    <div style="background:#730e1b;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
      <div style="font-size:12px;letter-spacing:2px;color:#d4af37;text-transform:uppercase">Order received</div>
      <div style="font-size:20px;font-weight:bold;margin-top:4px">${escapeHtml(order.campaignName)}</div>
    </div>
    <div style="border:1px solid #eee;border-top:0;padding:24px;border-radius:0 0 12px 12px">
      <p>Hello ${escapeHtml(name)}, thank you for your support!</p>
      <p style="margin:16px 0 4px;font-size:12px;color:#666;text-transform:uppercase;letter-spacing:1px">Reference code</p>
      <p style="margin:0;font-size:24px;font-weight:bold;letter-spacing:2px;color:#730e1b">${escapeHtml(order.referenceCode)}</p>
      ${order.chapter ? `<p style="margin:8px 0 0;font-size:13px;color:#555">Chapter: ${escapeHtml(order.chapter)}</p>` : ''}
      <table style="width:100%;border-collapse:collapse;margin-top:20px;font-size:14px">${rows}
        <tr><td style="padding:12px 0;font-weight:bold">Total</td>
        <td style="padding:12px 0;text-align:right;font-weight:bold">${peso(order.total)}</td></tr>
      </table>
      <p style="background:#faf6e8;border-left:3px solid #d4af37;padding:12px;font-size:14px">
        <strong>Next step:</strong> ${
          order.paymentMethods?.length
            ? `pay <strong>${peso(order.total)}</strong> using any option below and put <strong>${escapeHtml(order.referenceCode)}</strong> in the message.`
            : 'pay any chapter officer (cash or GCash) and show your reference code.'
        }
        We will let you know when your order is ready to claim.
        <br /><span style="font-size:12px;color:#666">Already paid? Reply to this email with your receipt screenshot.</span>
      </p>
      ${(order.paymentMethods ?? [])
        .map(
          (m) => `<div style="border:1px solid #eee;border-radius:10px;padding:12px;margin:8px 0;text-align:center">
        <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#730e1b;font-weight:bold">${escapeHtml(m.label)}</div>
        ${m.qr_url ? `<img src="${escapeHtml(m.qr_url)}" alt="${escapeHtml(m.label)} QR" width="180" style="margin:8px auto;display:block" />` : ''}
        <div style="font-size:14px">${escapeHtml([m.account_name, m.account_number].filter(Boolean).join(' · '))}</div>
      </div>`,
        )
        .join('')}
      <p style="font-size:13px"><a href="${escapeHtml(order.campaignUrl)}" style="color:#730e1b">View the fundraiser</a></p>
      <p style="font-size:12px;color:#888">T. De Leon Chapter 47, Order of DeMolay</p>
    </div>
  </div>`;

  try {
    await config.transporter.sendMail({
      from: config.from,
      replyTo: config.replyTo,
      to: order.to,
      subject: `Order ${order.referenceCode} — ${order.campaignName}`,
      text,
      html,
    });
    return true;
  } catch (error) {
    console.error('[orderEmail] Failed to send confirmation', error);
    return false;
  }
}

export function siteUrl(): string {
  return (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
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
    <div style="background:#730e1b;color:#fff;padding:20px 24px;border-radius:12px 12px 0 0">
      <div style="font-size:12px;letter-spacing:2px;color:#d4af37;text-transform:uppercase">${copy.kicker}</div>
      <div style="font-size:20px;font-weight:bold;margin-top:4px">${escapeHtml(input.campaignName)}</div>
    </div>
    <div style="border:1px solid #eee;border-top:0;padding:24px;border-radius:0 0 12px 12px">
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
