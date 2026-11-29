import 'server-only';

import { jsPDF } from 'jspdf';
import nodemailer from 'nodemailer';

import { BRAND_SPONSOR, BRAND_TITLE, brandLogos, emailHeaderHtml, emailLogoAttachments } from '@/lib/emailBrand';
import { cleanEmail, cleanText, isValidEmail } from '@/lib/validation';

const DEFAULT_CHAPTER_EMAIL = 'tdeleonchapter47@gmail.com';
const DEFAULT_SMTP_HOST = 'smtp.gmail.com';
const DEFAULT_SMTP_PORT = 465;

export type PetitionerApprovalRecipient = {
  id: number;
  name: string;
  age: number | null;
  email: string;
  phone?: string | null;
  address?: string | null;
  school?: string | null;
  reason?: string | null;
  submitted_at?: string | null;
};

export class PetitionerApprovalMailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PetitionerApprovalMailError';
  }
}

function readBooleanEnv(name: string, fallback: boolean) {
  const value = process.env[name];
  if (!value) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

function readNumberEnv(name: string, fallback: number) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formatDate(value?: string | Date | null) {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

function toFileSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'petitioner';
}

function getMailConfig() {
  const host = cleanText(process.env.SMTP_HOST, 255) || DEFAULT_SMTP_HOST;
  const port = readNumberEnv('SMTP_PORT', DEFAULT_SMTP_PORT);
  const secure = readBooleanEnv('SMTP_SECURE', port === 465);
  const user = cleanEmail(process.env.SMTP_USER || DEFAULT_CHAPTER_EMAIL, 255);
  const pass = String(process.env.SMTP_PASS ?? '').replace(/\s+/g, '');
  const replyTo = cleanEmail(process.env.PETITIONER_CONSENT_REPLY_TO || user || DEFAULT_CHAPTER_EMAIL, 255);
  const from =
    cleanText(process.env.PETITIONER_CONSENT_FROM, 255) || `T. De Leon Chapter 47 <${replyTo}>`;

  if (!user || !pass) {
    throw new PetitionerApprovalMailError(
      'Approval email is not configured. Add SMTP_USER and SMTP_PASS to .env.local before approving petitioners.',
    );
  }

  return { host, port, secure, user, pass, from, replyTo };
}

const MAROON: [number, number, number] = [115, 14, 27];
const GOLD: [number, number, number] = [212, 175, 55];
const BLANK = '';

export function buildParentConsentPdf(recipient: PetitionerApprovalRecipient, contactEmail: string) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 56;
  const contentWidth = pageWidth - margin * 2;
  const center = pageWidth / 2;

  const petitionerName = cleanText(recipient.name, 255);
  const petitionerAge = recipient.age ? String(recipient.age) : BLANK;
  const petitionerPhone = cleanText(recipient.phone, 80);
  const petitionerSchool = cleanText(recipient.school, 255);
  const petitionerAddress = cleanText(recipient.address, 500);

  // ── Letterhead ──────────────────────────────────────────────
  const logos = brandLogos();
  const logoSize = 66;
  const logoTop = 40;
  doc.addImage(new Uint8Array(logos.demolay), 'PNG', margin, logoTop, logoSize, logoSize);
  doc.addImage(new Uint8Array(logos.lodge), 'JPEG', pageWidth - margin - logoSize, logoTop, logoSize, logoSize);

  doc.setTextColor(...MAROON);
  doc.setFont('times', 'bold');
  doc.setFontSize(17);
  doc.text(BRAND_TITLE, center, logoTop + 26, { align: 'center' });

  doc.setTextColor(40, 40, 40);
  doc.setFont('times', 'italic');
  doc.setFontSize(10.5);
  const sponsorLines = doc.splitTextToSize(BRAND_SPONSOR, contentWidth - logoSize * 2 - 24);
  doc.text(sponsorLines, center, logoTop + 44, { align: 'center' });

  let y = logoTop + logoSize + 16;
  doc.setDrawColor(...MAROON);
  doc.setLineWidth(1.6);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(margin, y + 3.5, pageWidth - margin, y + 3.5);

  // ── Title ───────────────────────────────────────────────────
  y += 38;
  doc.setTextColor(0, 0, 0);
  doc.setFont('times', 'bold');
  doc.setFontSize(15);
  doc.text('PARENT / GUARDIAN CONSENT FORM', center, y, { align: 'center' });

  y += 28;
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  doc.text(`Date: ${formatDate(new Date())}`, pageWidth - margin, y, { align: 'right' });

  // ── Petitioner details ──────────────────────────────────────
  const field = (label: string, value: string, x: number, width: number, top: number) => {
    doc.setFont('times', 'bold');
    doc.text(`${label}:`, x, top);
    const labelWidth = doc.getTextWidth(`${label}: `);
    doc.setFont('times', 'normal');
    const fitted = doc.splitTextToSize(value, width - labelWidth - 4)[0] ?? '';
    doc.text(fitted, x + labelWidth + 2, top - 1);
    doc.setDrawColor(60, 60, 60);
    doc.setLineWidth(0.5);
    doc.line(x + labelWidth, top + 3, x + width, top + 3);
  };

  y += 26;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('PETITIONER INFORMATION', margin, y);

  doc.setFontSize(11.5);
  const gap = 20;
  const half = (contentWidth - gap) / 2;
  y += 24;
  field('Name of Petitioner', petitionerName, margin, contentWidth, y);
  y += 24;
  field('Age', petitionerAge, margin, half, y);
  field('Contact No.', petitionerPhone, margin + half + gap, half, y);
  y += 24;
  field('School', petitionerSchool, margin, contentWidth, y);
  y += 24;
  field('Address', petitionerAddress, margin, contentWidth, y);

  // ── Consent statement ───────────────────────────────────────
  y += 34;
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text('CONSENT', margin, y);

  y += 20;
  doc.setFont('times', 'normal');
  doc.setFontSize(11.5);
  const lineHeight = 16;
  const paragraphs = [
    `I, ____________________________, of legal age, being the parent / legal guardian of ${
      petitionerName || '______________________________'
    }, hereby give my full consent for him to petition for membership in, and to take part in the meetings, ceremonies, activities and functions of, the ${BRAND_TITLE}, sponsored by Isabela Masonic Lodge No. 60 of Free and Accepted Masons.`,
    'I understand that all chapter activities are conducted under the supervision of the Chapter Advisory Council. I agree that the Chapter, its officers and advisors shall not be held liable for any accident or injury that is not due to their negligence, and I allow the chapter to use photographs taken during its activities.',
    'I further certify that the information stated above is true and correct to the best of my knowledge.',
  ];
  paragraphs.forEach((text) => {
    const lines = doc.splitTextToSize(text, contentWidth);
    doc.text(text, margin, y, { maxWidth: contentWidth, align: 'justify' });
    y += lines.length * lineHeight + 8;
  });

  // ── Signatures ──────────────────────────────────────────────
  const signLine = (caption: string, x: number, width: number, top: number) => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.7);
    doc.line(x, top, x + width, top);
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(caption, x + width / 2, top + 13, { align: 'center' });
  };

  y += 40;
  signLine('Signature over Printed Name of Parent / Guardian', margin, half, y);
  signLine('Date Signed', margin + half + gap, half, y);
  y += 46;
  signLine('Relationship to Petitioner', margin, half, y);
  signLine('Contact Number of Parent / Guardian', margin + half + gap, half, y);

  y += 66;
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.text('Noted by:', margin + half + gap, y - 30);
  signLine('Signature of Petitioner', margin, half, y);
  signLine('Chapter Advisor', margin + half + gap, half, y);

  // ── Footer ──────────────────────────────────────────────────
  const footerY = pageHeight - 42;
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.line(margin, footerY - 14, pageWidth - margin, footerY - 14);
  doc.setFont('times', 'italic');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 90, 90);
  doc.text(
    `Please return the signed form to the chapter officers. For questions, email ${contactEmail}.`,
    center,
    footerY,
    { align: 'center' },
  );

  return Buffer.from(doc.output('arraybuffer'));
}

export async function sendPetitionerApprovalEmail(recipient: PetitionerApprovalRecipient) {
  const safeEmail = cleanEmail(recipient.email, 255);
  if (!safeEmail || !isValidEmail(safeEmail)) {
    throw new PetitionerApprovalMailError('The petitioner does not have a valid email address.');
  }

  const config = getMailConfig();
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  const attachment = buildParentConsentPdf({ ...recipient, email: safeEmail }, config.replyTo);
  const petitionerName = cleanText(recipient.name, 255) || 'Petitioner';
  const safeName = escapeHtml(petitionerName);

  try {
    await transporter.sendMail({
      from: config.from,
      replyTo: config.replyTo,
      to: safeEmail,
      subject: 'T. De Leon Chapter 47 parent consent form',
      text: [
        `Hello ${petitionerName},`,
        '',
        'Thank you for submitting your membership petition to T. De Leon Chapter 47.',
        'We reviewed your petition and attached the parent / guardian consent form needed for the next step.',
        '',
        'Please print the form, ask your parent or guardian to sign it, and send the signed copy back to the chapter.',
        'If the attachment does not open or you need another copy, just reply to this email.',
        '',
        `This message was sent to ${safeEmail} because this address was used on the petition form.`,
        '',
        `If you have questions, reply to ${config.replyTo}.`,
        '',
        'Sincerely,',
        BRAND_TITLE,
      ].join('\n'),
      html: [
        '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111">',
        emailHeaderHtml(),
        '<div style="border:1px solid #eee;border-top:0;padding:24px;border-radius:0 0 12px 12px;font-size:14px;line-height:1.5">',
        `<p>Hello ${safeName},</p>`,
        '<p>Thank you for submitting your membership petition to T. De Leon Chapter 47.</p>',
        '<p>We reviewed your petition and attached the <strong>parent / guardian consent form</strong> needed for the next step.</p>',
        '<p>Please print the form, ask your parent or guardian to sign it, and send the signed copy back to the chapter.</p>',
        '<p>If the attachment does not open or you need another copy, just reply to this email.</p>',
        `<p style="font-size:12px;color:#666">This message was sent to <strong>${safeEmail}</strong> because this address was used on the petition form.</p>`,
        `<p>If you have questions, reply to <a href="mailto:${config.replyTo}" style="color:#730e1b">${config.replyTo}</a>.</p>`,
        `<p>Sincerely,<br />${BRAND_TITLE}</p>`,
        '</div></div>',
      ].join(''),
      attachments: [
        ...emailLogoAttachments(),
        {
          filename: `parent-consent-${toFileSlug(petitionerName)}.pdf`,
          content: attachment,
          contentType: 'application/pdf',
        },
      ],
    });
  } catch (error) {
    console.error('Failed to send petitioner approval email', error);
    throw new PetitionerApprovalMailError(
      'The petitioner was not approved because the consent email could not be sent. Check your SMTP settings and try again.',
    );
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}
