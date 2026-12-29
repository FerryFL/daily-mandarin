export type MembershipEmailTemplateType =
  | "payment_success"
  | "expiry_reminder";

export interface MembershipEmailData {
  recipientName: string;
  recipientEmail: string;
  durationMonths: number;
  amountIdr: number;
  paymentMethod: string;
  invoiceNumber: string;
  paidAt: Date;
  expiresAt: Date;
  appUrl: string;
  supportEmail: string;
  includeTestTag?: boolean;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const MEMBERSHIP_PRESETS: Array<{
  months: number;
  label: string;
  defaultPriceIdr: number;
}> = [
  { months: 1, label: "1 Bulan", defaultPriceIdr: 49000 },
  { months: 3, label: "3 Bulan", defaultPriceIdr: 129000 },
  { months: 6, label: "6 Bulan", defaultPriceIdr: 239000 },
  { months: 12, label: "12 Bulan", defaultPriceIdr: 449000 },
];

export function formatIdr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatDateIdWib(date: Date, includeTime = false): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(includeTime
      ? {
          hour: "2-digit",
          minute: "2-digit",
        }
      : {}),
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function addMonthsToDate(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  const targetDay = result.getDate();
  result.setMonth(result.getMonth() + months);
  // Handle month-end rollover (e.g. Jan 31 + 1 month -> Feb 28)
  if (result.getDate() < targetDay) {
    result.setDate(0);
  }
  return result;
}

export function generateInvoiceNumber(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `INV-KM-${y}${m}${d}-${rand}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailShell(params: {
  preheader: string;
  accentColor: string;
  badgeText: string;
  badgeBg: string;
  badgeColor: string;
  heading: string;
  subheading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaHref: string;
  supportEmail: string;
  appUrl: string;
  footerNote: string;
}): string {
  const {
    preheader,
    accentColor,
    badgeText,
    badgeBg,
    badgeColor,
    heading,
    subheading,
    bodyHtml,
    ctaLabel,
    ctaHref,
    supportEmail,
    appUrl,
    footerNote,
  } = params;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(heading)}</title>
  <style>
    @media only screen and (max-width: 480px) {
      .email-outer { padding: 16px 10px !important; }
      .email-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .email-title { font-size: 21px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F5F5F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#1C1917;-webkit-font-smoothing:antialiased;">
  <!-- Hidden Preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${escapeHtml(preheader)}
  </div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-outer" style="background-color:#F5F5F4;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E7E5E4;box-shadow:0 4px 20px rgba(28,25,23,0.06);">
          <!-- Top Accent Bar -->
          <tr>
            <td style="height:6px;background-color:${accentColor};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Brand Header -->
          <tr>
            <td class="email-pad" style="padding:26px 32px 14px 32px;">
              <a href="${escapeHtml(appUrl)}" style="text-decoration:none;display:inline-block;white-space:nowrap;">
                <span style="display:inline-block;vertical-align:middle;width:36px;height:36px;border-radius:10px;background-color:#FF5A5F;color:#FFFFFF;font-weight:900;font-size:18px;line-height:36px;text-align:center;">
                  汉
                </span>
                <span style="display:inline-block;vertical-align:middle;margin-left:10px;font-size:18px;font-weight:800;color:#1C1917;letter-spacing:-0.02em;">
                  Kawan Mandarin
                </span>
              </a>
            </td>
          </tr>

          <!-- Status Badge & Hero Heading -->
          <tr>
            <td class="email-pad" style="padding:4px 32px 0 32px;">
              <div style="margin:0 0 12px 0;">
                <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;white-space:nowrap;line-height:1.2;">
                  &#9679;&nbsp; ${escapeHtml(badgeText)}
                </span>
              </div>
              <h1 class="email-title" style="margin:0 0 8px 0;font-size:24px;line-height:1.3;font-weight:800;color:#1C1917;letter-spacing:-0.02em;">
                ${escapeHtml(heading)}
              </h1>
              <p style="margin:0;font-size:15px;line-height:1.6;color:#57534E;">
                ${escapeHtml(subheading)}
              </p>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-pad" style="padding:24px 32px 8px 32px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Primary CTA -->
          <tr>
            <td align="center" class="email-pad" style="padding:16px 32px 32px 32px;">
              <a href="${escapeHtml(ctaHref)}" style="display:inline-block;padding:14px 28px;border-radius:14px;background-color:#FF5A5F;color:#FFFFFF;font-size:14px;font-weight:800;text-decoration:none;letter-spacing:0.01em;">
                ${escapeHtml(ctaLabel)}
              </a>
            </td>
          </tr>

          <!-- Divider -->
          <tr>
            <td class="email-pad" style="padding:0 32px;">
              <div style="height:1px;background-color:#E7E5E4;font-size:0;line-height:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="email-pad" style="padding:20px 32px 28px 32px;background-color:#FAFAF9;">
              <p style="margin:0 0 8px 0;font-size:12px;line-height:1.6;color:#78716C;">
                ${escapeHtml(footerNote)}
              </p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#78716C;">
                Butuh bantuan? Hubungi kami di
                <a href="mailto:${escapeHtml(supportEmail)}" style="color:#FF5A5F;font-weight:700;text-decoration:none;">
                  ${escapeHtml(supportEmail)}
                </a>
              </p>
              <p style="margin:12px 0 0 0;font-size:11px;color:#A8A29E;">
                &copy; ${new Date().getFullYear()} Kawan Mandarin &middot; kawanmandarin.com
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderPaymentSuccessEmail(
  data: MembershipEmailData
): RenderedEmail {
  const planName = `Kawan Mandarin Pro (${data.durationMonths} Bulan)`;
  const paidAtStr = `${formatDateIdWib(data.paidAt, true)} WIB`;
  const expiresAtStr = `${formatDateIdWib(data.expiresAt, false)} (23:59 WIB)`;
  const amountStr = formatIdr(data.amountIdr);
  const testPrefix = data.includeTestTag ? "[TEST] " : "";
  const safeName = data.recipientName.trim() || "Kawan";

  const subject = `${testPrefix}Pembayaran Berhasil! Bukti Bayar ${data.invoiceNumber} — Kawan Mandarin`;

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#292524;">
      Halo <strong>${escapeHtml(safeName)}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#57534E;">
      Terima kasih banyak telah berlangganan <strong>${escapeHtml(planName)}</strong>! Pembayaran kamu sudah kami terima dan akses penuh membership kamu kini sudah aktif.
    </p>

    <!-- Membership Active Period Highlight -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:14px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0 0 4px 0;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#047857;">
            Masa Aktif Membership
          </p>
          <p style="margin:0;font-size:16px;font-weight:800;color:#065F46;">
            Aktif hingga ${escapeHtml(expiresAtStr)}
          </p>
          <p style="margin:4px 0 0 0;font-size:12px;color:#047857;">
            Durasi paket: ${data.durationMonths} bulan penuh
          </p>
        </td>
      </tr>
    </table>

    <!-- Invoice Details Table -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAFAF9;border:1px solid #E7E5E4;border-radius:14px;overflow:hidden;">
      <tr>
        <td colspan="2" style="padding:14px 20px;background-color:#F5F5F4;border-bottom:1px solid #E7E5E4;">
          <span style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#44403C;">
            Bukti Pembayaran / Invoice
          </span>
        </td>
      </tr>
      <tr>
        <td style="padding:12px 20px 6px 20px;font-size:13px;color:#78716C;">Nomor Invoice</td>
        <td align="right" style="padding:12px 20px 6px 20px;font-size:13px;font-weight:700;color:#1C1917;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
          ${escapeHtml(data.invoiceNumber)}
        </td>
      </tr>
      <tr>
        <td style="padding:6px 20px;font-size:13px;color:#78716C;">Tanggal Bayar</td>
        <td align="right" style="padding:6px 20px;font-size:13px;font-weight:600;color:#1C1917;">
          ${escapeHtml(paidAtStr)}
        </td>
      </tr>
      <tr>
        <td style="padding:6px 20px;font-size:13px;color:#78716C;">Paket</td>
        <td align="right" style="padding:6px 20px;font-size:13px;font-weight:600;color:#1C1917;">
          ${escapeHtml(planName)}
        </td>
      </tr>
      <tr>
        <td style="padding:6px 20px;font-size:13px;color:#78716C;">Metode Pembayaran</td>
        <td align="right" style="padding:6px 20px;font-size:13px;font-weight:600;color:#1C1917;">
          ${escapeHtml(data.paymentMethod)}
        </td>
      </tr>
      <tr>
        <td style="padding:6px 20px 12px 20px;font-size:13px;color:#78716C;">Email Akun</td>
        <td align="right" style="padding:6px 20px 12px 20px;font-size:13px;font-weight:600;color:#1C1917;">
          ${escapeHtml(data.recipientEmail)}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 20px;border-top:1px dashed #D6D3D1;font-size:14px;font-weight:800;color:#1C1917;">
          Total Dibayar
        </td>
        <td align="right" style="padding:14px 20px;border-top:1px dashed #D6D3D1;font-size:17px;font-weight:900;color:#FF5A5F;">
          ${escapeHtml(amountStr)}
        </td>
      </tr>
    </table>

    <p style="margin:18px 0 0 0;font-size:13px;line-height:1.6;color:#78716C;">
      Simpan email ini sebagai bukti pembayaran resmi kamu. Selamat belajar Mandarin dan terus jaga streak harianmu!
    </p>
  `;

  const html = renderEmailShell({
    preheader: `Terima kasih! Pembayaran ${amountStr} (${data.invoiceNumber}) berhasil. Membership aktif hingga ${formatDateIdWib(data.expiresAt, false)}.`,
    accentColor: "#10B981",
    badgeText: "Lunas",
    badgeBg: "#D1FAE5",
    badgeColor: "#065F46",
    heading: "Terima Kasih! Pembayaran Berhasil",
    subheading: `Membership ${planName} kamu sudah aktif dan siap digunakan.`,
    bodyHtml,
    ctaLabel: "Mulai Belajar Sekarang",
    ctaHref: data.appUrl,
    supportEmail: data.supportEmail,
    appUrl: data.appUrl,
    footerNote:
      "Email ini adalah bukti pembayaran otomatis dari Kawan Mandarin melalui Midtrans.",
  });

  const text = [
    `Halo ${safeName},`,
    "",
    `Terima kasih telah berlangganan ${planName} di Kawan Mandarin!`,
    "Pembayaran kamu telah kami terima dan membership kamu kini sudah aktif.",
    "",
    "--- BUKTI PEMBAYARAN / INVOICE ---",
    `Nomor Invoice     : ${data.invoiceNumber}`,
    `Tanggal Bayar     : ${paidAtStr}`,
    `Paket             : ${planName}`,
    `Metode Pembayaran : ${data.paymentMethod}`,
    `Total Dibayar     : ${amountStr}`,
    `Status            : LUNAS`,
    `Berlaku Hingga    : ${expiresAtStr}`,
    "----------------------------------",
    "",
    `Mulai belajar sekarang: ${data.appUrl}`,
    "",
    `Butuh bantuan? Hubungi ${data.supportEmail}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderExpiryReminderEmail(
  data: MembershipEmailData
): RenderedEmail {
  const planName = `Kawan Mandarin Pro (${data.durationMonths} Bulan)`;
  const expiresAtStr = `${formatDateIdWib(data.expiresAt, false)} (23:59 WIB)`;
  const testPrefix = data.includeTestTag ? "[TEST] " : "";
  const safeName = data.recipientName.trim() || "Kawan";
  const renewUrl = `${data.appUrl.replace(/\/+$/, "")}/shop`;

  const subject = `${testPrefix}Pengingat: Membership Kawan Mandarin kamu berakhir besok!`;

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:15px;line-height:1.65;color:#292524;">
      Halo <strong>${escapeHtml(safeName)}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#57534E;">
      Sekadar mengingatkan dengan ramah bahwa paket <strong>${escapeHtml(planName)}</strong> kamu akan segera berakhir <strong>besok</strong>.
    </p>

    <!-- Expiry Warning Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:22px;background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:14px;">
      <tr>
        <td style="padding:18px 20px;">
          <p style="margin:0 0 4px 0;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#B45309;">
            Sisa Waktu Membership &middot; H-1
          </p>
          <p style="margin:0;font-size:17px;font-weight:800;color:#92400E;">
            Berakhir pada ${escapeHtml(expiresAtStr)}
          </p>
          <p style="margin:6px 0 0 0;font-size:12px;color:#B45309;">
            Paket saat ini: ${escapeHtml(planName)} &middot; Akun: ${escapeHtml(data.recipientEmail)}
          </p>
        </td>
      </tr>
    </table>

    <!-- Benefits Reminder -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#FAFAF9;border:1px solid #E7E5E4;border-radius:14px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0 0 10px 0;font-size:13px;font-weight:800;color:#1C1917;">
            Perpanjang sekarang agar belajar Mandarin tetap lancar:
          </p>
          <p style="margin:0 0 6px 0;font-size:13px;line-height:1.5;color:#57534E;">
            &#10003;&nbsp; Akses penuh seluruh video Mandarin dengan Pinyin &amp; terjemahan interaktif
          </p>
          <p style="margin:0 0 6px 0;font-size:13px;line-height:1.5;color:#57534E;">
            &#10003;&nbsp; Latihan Flashcard &amp; Fill-in-the-Blank tanpa batas
          </p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#57534E;">
            &#10003;&nbsp; Progres kata tersimpan &amp; streak harian tetap terjaga
          </p>
        </td>
      </tr>
    </table>

    <p style="margin:18px 0 0 0;font-size:13px;line-height:1.6;color:#78716C;">
      Jika kamu sudah melakukan perpanjangan, silakan abaikan email pengingat ini. Terima kasih telah belajar bersama Kawan Mandarin!
    </p>
  `;

  const html = renderEmailShell({
    preheader: `Membership ${planName} kamu akan berakhir besok (${formatDateIdWib(data.expiresAt, false)}). Perpanjang sekarang agar akses tetap aktif.`,
    accentColor: "#F59E0B",
    badgeText: "Berakhir Besok",
    badgeBg: "#FEF3C7",
    badgeColor: "#92400E",
    heading: "Membership Kamu Berakhir Besok",
    subheading:
      "Jangan sampai progres belajar Mandarin kamu terhenti. Perpanjang paketmu sekarang.",
    bodyHtml,
    ctaLabel: "Perpanjang Membership",
    ctaHref: renewUrl,
    supportEmail: data.supportEmail,
    appUrl: data.appUrl,
    footerNote:
      "Email pengingat otomatis ini dikirim 1 hari sebelum masa aktif membership Kawan Mandarin kamu berakhir.",
  });

  const text = [
    `Halo ${safeName},`,
    "",
    `Pengingat: Paket ${planName} kamu di Kawan Mandarin akan berakhir BESOK.`,
    `Tanggal Berakhir: ${expiresAtStr}`,
    `Akun: ${data.recipientEmail}`,
    "",
    "Perpanjang membership sekarang agar akses penuh video interaktif, flashcard, dan progres belajar kamu tetap lancar:",
    renewUrl,
    "",
    "Jika kamu sudah melakukan perpanjangan, silakan abaikan email ini.",
    `Butuh bantuan? Hubungi ${data.supportEmail}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderMembershipEmail(
  template: MembershipEmailTemplateType,
  data: MembershipEmailData
): RenderedEmail {
  if (template === "expiry_reminder") {
    return renderExpiryReminderEmail(data);
  }
  return renderPaymentSuccessEmail(data);
}
