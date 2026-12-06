import nodemailer from 'nodemailer';
import { config } from '../config/config.js';

const formatTimestamp = (value) => {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Builds subject, plain-text, and HTML content for canteen admin order confirmation emails.
 */
export const buildOrderConfirmedEmailContent = (order) => {
  const orderCode = order.orderCode || `CC${order.orderNumber}`;
  const studentName = order.studentName || 'Student';
  const rollNumber = order.rollNumber || 'N/A';
  const items = Array.isArray(order.items) ? order.items : [];
  const totalFormatted = Number(order.totalAmount || 0).toFixed(2);
  const createdFormatted = formatTimestamp(order.createdAt);
  const verifiedFormatted = formatTimestamp(order.verifiedAt);

  const subject = `[Campus Connect Canteen] Order ${orderCode} Confirmed (₹${totalFormatted})`;

  const itemLinesText = items
    .map((item) => {
      const qty = Number(item.quantity || 1);
      const unit = Number(item.unitPrice || item.unit_price || 0);
      const lineTotal = (qty * unit).toFixed(2);
      return `  - ${item.itemName || item.item_name} x ${qty} @ ₹${unit.toFixed(2)} = ₹${lineTotal}`;
    })
    .join('\n');

  const text = [
    `Campus Connect Canteen — Payment Verified & Order Confirmed`,
    ``,
    `Order Number: ${orderCode}`,
    `Student Name: ${studentName}`,
    `Roll Number: ${rollNumber}`,
    `Verification Status: Verified`,
    `Order Time: ${createdFormatted}`,
    `Confirmation Time: ${verifiedFormatted}`,
    ``,
    `Items:`,
    itemLinesText || '  (No items recorded)',
    ``,
    `Total Amount: ₹${totalFormatted} INR`,
  ].join('\n');

  const itemRowsHtml = items
    .map((item) => {
      const qty = Number(item.quantity || 1);
      const unit = Number(item.unitPrice || item.unit_price || 0);
      const lineTotal = (qty * unit).toFixed(2);
      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">${escapeHtml(item.itemName || item.item_name)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:center;">${qty}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${unit.toFixed(2)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;">₹${lineTotal}</td>
        </tr>`;
    })
    .join('');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;color:#111827;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:18px 24px;">
        <h2 style="margin:0;font-size:18px;">Canteen Order Confirmed — ${escapeHtml(orderCode)}</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">Manual UPI payment verified by canteen admin</p>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px;">
          <tr><td style="padding:4px 0;color:#6b7280;width:170px;">Order Number</td><td style="padding:4px 0;font-weight:700;">${escapeHtml(orderCode)}</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Student Name</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(studentName)}</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Roll Number</td><td style="padding:4px 0;">${escapeHtml(rollNumber)}</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Verification Status</td><td style="padding:4px 0;color:#059669;font-weight:600;">Verified</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Order Time</td><td style="padding:4px 0;">${escapeHtml(createdFormatted)}</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Confirmation Time</td><td style="padding:4px 0;">${escapeHtml(verifiedFormatted)}</td></tr>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:14px;border:1px solid #e5e7eb;border-radius:8px;">
          <thead>
            <tr style="background:#f9fafb;text-align:left;">
              <th style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">Item</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:center;">Qty</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">Price</th>
              <th style="padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>${itemRowsHtml}</tbody>
        </table>
        <div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border-radius:8px;display:flex;justify-content:space-between;font-size:16px;font-weight:700;">
          <span>Total Confirmed Amount</span>
          <span>₹${totalFormatted} INR</span>
        </div>
      </div>
    </div>
  `;

  return { subject, text, html };
};

let customMailerOverride = null;

/**
 * Allows automated tests to inject an isolated transport implementation.
 */
export const setEmailTransportForTesting = (fn) => {
  customMailerOverride = fn;
};

/**
 * Sends a confirmation notification email to CANTEEN_ADMIN_EMAIL.
 * Never throws; returns structured delivery status so confirmation transaction can still succeed.
 */
export const sendOrderConfirmedEmail = async (orderDetails) => {
  const recipient = (config.canteenAdminEmail || process.env.CANTEEN_ADMIN_EMAIL || '').trim();
  const { subject, text, html } = buildOrderConfirmedEmailContent(orderDetails);

  if (typeof customMailerOverride === 'function') {
    return customMailerOverride({ to: recipient || 'admin@test.local', subject, text, html, orderDetails });
  }

  if (!recipient) {
    return {
      sent: false,
      skipped: true,
      reason: 'CANTEEN_ADMIN_EMAIL is not configured on the server.',
    };
  }

  const resendApiKey = (config.resendApiKey || process.env.RESEND_API_KEY || '').trim();
  const resendFrom = (config.resendFromEmail || process.env.RESEND_FROM_EMAIL || '').trim();

  if (resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resendFrom || 'Campus Connect Canteen <onboarding@resend.dev>',
          to: [recipient],
          subject,
          text,
          html,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          sent: false,
          skipped: false,
          provider: 'resend',
          reason: data?.message || `Resend HTTP ${res.status}`,
        };
      }
      return {
        sent: true,
        skipped: false,
        provider: 'resend',
        messageId: data?.id || null,
      };
    } catch (err) {
      return {
        sent: false,
        skipped: false,
        provider: 'resend',
        reason: err.message,
      };
    }
  }

  const smtpHost = (config.smtp?.host || process.env.SMTP_HOST || '').trim();
  const smtpUser = (config.smtp?.user || process.env.SMTP_USER || '').trim();
  const smtpPass = (config.smtp?.pass || process.env.SMTP_PASS || '').trim();

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: config.smtp?.port || Number(process.env.SMTP_PORT) || 587,
        secure: config.smtp?.secure ?? process.env.SMTP_SECURE === 'true',
        auth: { user: smtpUser, pass: smtpPass },
      });

      const info = await transporter.sendMail({
        from: config.smtp?.from || process.env.SMTP_FROM || smtpUser,
        to: recipient,
        subject,
        text,
        html,
      });

      return {
        sent: true,
        skipped: false,
        provider: 'smtp',
        messageId: info.messageId || null,
      };
    } catch (err) {
      return {
        sent: false,
        skipped: false,
        provider: 'smtp',
        reason: err.message,
      };
    }
  }

  return {
    sent: false,
    skipped: true,
    reason: 'No email transport configured (set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS).',
  };
};
