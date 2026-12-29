import { NextRequest, NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import {
  getDefaultFromEmail,
  isResendConfigured,
  sendResendEmail,
} from "@/lib/email/resend";
import {
  addMonthsToDate,
  generateInvoiceNumber,
  MEMBERSHIP_PRESETS,
  renderMembershipEmail,
  type MembershipEmailTemplateType,
} from "@/lib/email/templates";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getSupportEmail(): string {
  return "support@kawanmandarin.com";
}

function getAppUrl(): string {
  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.BETTER_AUTH_URL?.trim();
  if (configured && !configured.includes("localhost")) {
    return configured.replace(/\/+$/, "");
  }
  return "https://kawanmandarin.com";
}

function normalizeFromAddress(rawFrom?: string): string {
  const trimmed = rawFrom?.trim();
  if (!trimmed) return getDefaultFromEmail();
  if (trimmed.includes("<") && trimmed.includes(">")) {
    return trimmed;
  }
  return `Kawan Mandarin <${trimmed}>`;
}

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return NextResponse.json({
    resendConfigured: isResendConfigured(),
    defaultFrom: getDefaultFromEmail(),
    supportEmail: getSupportEmail(),
    appUrl: getAppUrl(),
    presets: MEMBERSHIP_PRESETS,
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action: "preview" | "send" =
      body?.action === "preview" ? "preview" : "send";
    const template: MembershipEmailTemplateType =
      body?.template === "expiry_reminder"
        ? "expiry_reminder"
        : "payment_success";

    const to = typeof body?.to === "string" ? body.to.trim() : "";
    if (action === "send" && !EMAIL_REGEX.test(to)) {
      return NextResponse.json(
        { error: "Alamat email tujuan tidak valid." },
        { status: 400 }
      );
    }

    const durationRaw = Number(body?.durationMonths);
    const durationMonths =
      Number.isFinite(durationRaw) && durationRaw >= 1 && durationRaw <= 36
        ? Math.floor(durationRaw)
        : 1;

    const preset = MEMBERSHIP_PRESETS.find((p) => p.months === durationMonths);
    const amountRaw = Number(body?.amountIdr);
    const amountIdr =
      Number.isFinite(amountRaw) && amountRaw >= 0
        ? Math.round(amountRaw)
        : preset?.defaultPriceIdr ?? durationMonths * 49000;

    const recipientName =
      typeof body?.recipientName === "string" && body.recipientName.trim()
        ? body.recipientName.trim()
        : admin.name || "Kawan";

    const paymentMethod =
      typeof body?.paymentMethod === "string" && body.paymentMethod.trim()
        ? body.paymentMethod.trim()
        : "QRIS (Midtrans)";

    const invoiceNumber =
      typeof body?.invoiceNumber === "string" && body.invoiceNumber.trim()
        ? body.invoiceNumber.trim()
        : generateInvoiceNumber();

    const includeTestTag = Boolean(body?.includeTestTag);
    const from = normalizeFromAddress(
      typeof body?.from === "string" ? body.from : undefined
    );

    const now = new Date();
    const expiresAt =
      template === "expiry_reminder"
        ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
        : addMonthsToDate(now, durationMonths);

    const rendered = renderMembershipEmail(template, {
      recipientName,
      recipientEmail: to || admin.email || "user@kawanmandarin.com",
      durationMonths,
      amountIdr,
      paymentMethod,
      invoiceNumber,
      paidAt: now,
      expiresAt,
      appUrl: getAppUrl(),
      supportEmail: getSupportEmail(),
      includeTestTag,
    });

    if (action === "preview") {
      return NextResponse.json({
        ok: true,
        from,
        to: to || admin.email || "",
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        invoiceNumber,
        expiresAt: expiresAt.toISOString(),
      });
    }

    const result = await sendResendEmail({
      to,
      from,
      replyTo: getSupportEmail(),
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });

    return NextResponse.json({
      ok: true,
      id: result.id,
      from: result.from,
      to: result.to[0] || to,
      subject: rendered.subject,
      invoiceNumber,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (err) {
    console.error("POST /api/admin/email-test error:", err);
    const message =
      err instanceof Error ? err.message : "Gagal memproses pengiriman email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
