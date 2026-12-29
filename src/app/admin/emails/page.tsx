"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  Calendar,
  CheckCircle2,
  Mail,
  Monitor,
  RefreshCw,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  AlertTriangle,
  Receipt,
  Clock,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import {
  addMonthsToDate,
  formatDateIdWib,
  formatIdr,
  generateInvoiceNumber,
  MEMBERSHIP_PRESETS,
  renderMembershipEmail,
  type MembershipEmailTemplateType,
} from "@/lib/email/templates";

const PAYMENT_METHODS = [
  "QRIS (Midtrans)",
  "BCA Virtual Account",
  "Mandiri Bill Payment",
  "BRI Virtual Account",
  "BNI Virtual Account",
  "GoPay",
  "ShopeePay",
  "Kartu Kredit / Debit",
];

const SENDER_PRESETS = [
  {
    label: "notifikasi@kawanmandarin.com",
    value: "Kawan Mandarin <notifikasi@kawanmandarin.com>",
  },
];

interface SendHistoryItem {
  id: string;
  sentAt: string;
  template: MembershipEmailTemplateType;
  to: string;
  from: string;
  durationMonths: number;
  subject: string;
  resendId?: string;
  status: "success" | "error";
  errorMessage?: string;
}

export default function AdminEmailsTestPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const toast = useToast();

  const [loadingConfig, setLoadingConfig] = useState(true);
  const [resendConfigured, setResendConfigured] = useState(false);
  const [supportEmail, setSupportEmail] = useState("support@kawanmandarin.com");
  const [appUrl, setAppUrl] = useState("https://kawanmandarin.com");

  // Form states
  const [template, setTemplate] =
    useState<MembershipEmailTemplateType>("payment_success");
  const [toEmail, setToEmail] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [fromEmail, setFromEmail] = useState(
    "Kawan Mandarin <notifikasi@kawanmandarin.com>"
  );
  const [durationMonths, setDurationMonths] = useState<number>(1);
  const [amountIdr, setAmountIdr] = useState<number>(49000);
  const [paymentMethod, setPaymentMethod] = useState<string>("QRIS (Midtrans)");
  const [invoiceNumber, setInvoiceNumber] = useState<string>(() =>
    generateInvoiceNumber()
  );
  const [includeTestTag, setIncludeTestTag] = useState<boolean>(true);

  // Preview & send states
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">(
    "desktop"
  );
  const [sending, setSending] = useState(false);
  const [history, setHistory] = useState<SendHistoryItem[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      setLoadingConfig(false);
      return;
    }

    if (user?.email && !toEmail) {
      setToEmail(user.email);
    }
    if (user?.name && !recipientName) {
      setRecipientName(user.name);
    }

    fetch("/api/admin/email-test", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setResendConfigured(Boolean(json.resendConfigured));
        if (json.defaultFrom) setFromEmail(json.defaultFrom);
        if (json.supportEmail) setSupportEmail(json.supportEmail);
        if (json.appUrl) setAppUrl(json.appUrl);
      })
      .catch(() => {})
      .finally(() => setLoadingConfig(false));
  }, [authLoading, isAdmin, user?.email, user?.name]);

  const handleSelectDuration = (months: number) => {
    const safeMonths = Math.max(1, Math.min(36, Math.floor(months || 1)));
    setDurationMonths(safeMonths);
    const preset = MEMBERSHIP_PRESETS.find((p) => p.months === safeMonths);
    if (preset) {
      setAmountIdr(preset.defaultPriceIdr);
    } else {
      setAmountIdr(safeMonths * 49000);
    }
  };

  const computedDates = useMemo(() => {
    const now = new Date();
    const expiresAt =
      template === "expiry_reminder"
        ? new Date(now.getTime() + 24 * 60 * 60 * 1000)
        : addMonthsToDate(now, durationMonths);
    return { paidAt: now, expiresAt };
  }, [template, durationMonths]);

  const livePreview = useMemo(() => {
    return renderMembershipEmail(template, {
      recipientName: recipientName.trim() || "Kawan",
      recipientEmail: toEmail.trim() || "member@kawanmandarin.com",
      durationMonths,
      amountIdr,
      paymentMethod,
      invoiceNumber: invoiceNumber.trim() || "INV-KM-TEST-0001",
      paidAt: computedDates.paidAt,
      expiresAt: computedDates.expiresAt,
      appUrl,
      supportEmail,
      includeTestTag,
    });
  }, [
    template,
    recipientName,
    toEmail,
    durationMonths,
    amountIdr,
    paymentMethod,
    invoiceNumber,
    computedDates,
    appUrl,
    supportEmail,
    includeTestTag,
  ]);

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTo = toEmail.trim();
    if (!trimmedTo || !trimmedTo.includes("@")) {
      toast.error("Masukkan alamat email tujuan yang valid.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/admin/email-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          template,
          to: trimmedTo,
          from: fromEmail.trim(),
          recipientName: recipientName.trim(),
          durationMonths,
          amountIdr,
          paymentMethod,
          invoiceNumber: invoiceNumber.trim(),
          includeTestTag,
        }),
      });

      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        const errMsg = json?.error || "Gagal mengirim test email.";
        toast.error(errMsg);
        setHistory((prev) => [
          {
            id: `${Date.now()}`,
            sentAt: new Date().toISOString(),
            template,
            to: trimmedTo,
            from: fromEmail.trim(),
            durationMonths,
            subject: livePreview.subject,
            status: "error",
            errorMessage: errMsg,
          },
          ...prev,
        ]);
        return;
      }

      toast.success(`Email berhasil dikirim ke ${trimmedTo}!`);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          sentAt: new Date().toISOString(),
          template,
          to: json.to || trimmedTo,
          from: json.from || fromEmail.trim(),
          durationMonths,
          subject: json.subject || livePreview.subject,
          resendId: json.id,
          status: "success",
        },
        ...prev,
      ]);

      // Auto-refresh invoice number for the next test
      if (template === "payment_success") {
        setInvoiceNumber(generateInvoiceNumber());
      }
    } catch {
      toast.error("Terjadi kesalahan jaringan saat mengirim email.");
    } finally {
      setSending(false);
    }
  };

  if (authLoading || loadingConfig) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-8 w-64 bg-stone-200 dark:bg-[#262B3D] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 h-[520px] bg-white dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
          <div className="lg:col-span-7 h-[520px] bg-white dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border-2 border-amber-200 dark:border-amber-800">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Halaman Khusus Admin
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-400">
          Kamu harus login sebagai admin untuk mengakses pengujian email membership.
        </p>
        <div className="pt-2">
          <Link
            href={user ? "/" : "/login"}
            className="inline-flex items-center px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500"
          >
            {user ? "Kembali ke Beranda" : "Login"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Admin Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2.5">
            <Mail className="w-6 h-6 text-[#FF5A5F]" />
            Test Email Membership
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Uji coba pengiriman email transaksi Midtrans &amp; pengingat masa aktif via Resend.
          </p>
        </div>

        {/* Resend Status Pill */}
        <div
          className={`self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border ${
            resendConfigured
              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"
          }`}
        >
          {resendConfigured ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              RESEND_API_KEY Aktif
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              RESEND_API_KEY Belum Diisi
            </>
          )}
        </div>
      </div>

      {/* Template Selector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setTemplate("payment_success")}
          className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
            template === "payment_success"
              ? "bg-white dark:bg-[#262B3D] border-[#FF5A5F] shadow-sm ring-2 ring-[#FF5A5F]/15"
              : "bg-white/70 dark:bg-[#262B3D]/60 border-stone-200 dark:border-[#343B54] hover:border-stone-300 dark:hover:border-[#465070]"
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              template === "payment_success"
                ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400"
                : "bg-stone-100 dark:bg-[#1D2130] text-stone-500"
            }`}
          >
            <Receipt className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                1. Pembayaran Berhasil &amp; Invoice
              </span>
              {template === "payment_success" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF5A5F] text-white">
                  Dipilih
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
              Ucapan terima kasih, bukti bayar/invoice Midtrans, nominal, dan info sampai kapan membership aktif.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTemplate("expiry_reminder")}
          className={`text-left p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3.5 ${
            template === "expiry_reminder"
              ? "bg-white dark:bg-[#262B3D] border-[#FF5A5F] shadow-sm ring-2 ring-[#FF5A5F]/15"
              : "bg-white/70 dark:bg-[#262B3D]/60 border-stone-200 dark:border-[#343B54] hover:border-stone-300 dark:hover:border-[#465070]"
          }`}
        >
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              template === "expiry_reminder"
                ? "bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400"
                : "bg-stone-100 dark:bg-[#1D2130] text-stone-500"
            }`}
          >
            <BellRing className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                2. Reminder H-1 Berakhir Besok
              </span>
              {template === "expiry_reminder" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF5A5F] text-white">
                  Dipilih
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
              Notifikasi pengingat 1 hari sebelum masa aktif membership habis dengan tombol perpanjang.
            </p>
          </div>
        </button>
      </div>

      {/* Main Split: Configuration Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form Controls */}
        <form
          onSubmit={handleSendTest}
          className="lg:col-span-5 bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
              Pengaturan Simulasi Email
            </h2>
          </div>

          {/* Email Tujuan */}
          <div className="space-y-1.5">
            <label
              htmlFor="email-to"
              className="block text-xs font-bold text-stone-700 dark:text-stone-300"
            >
              Kirim ke Email <span className="text-[#FF5A5F]">*</span>
            </label>
            <input
              id="email-to"
              type="email"
              required
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
            />
          </div>

          {/* Nama Penerima */}
          <div className="space-y-1.5">
            <label
              htmlFor="recipient-name"
              className="block text-xs font-bold text-stone-700 dark:text-stone-300"
            >
              Nama Penerima
            </label>
            <input
              id="recipient-name"
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Contoh: Ferry"
              className="w-full px-3.5 py-2.5 rounded-xl text-sm border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
            />
          </div>

          {/* Durasi Membership (Bulan) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
              Durasi Membership (Berapa Bulan)
            </label>
            <div className="grid grid-cols-4 gap-2">
              {MEMBERSHIP_PRESETS.map((preset) => {
                const active = durationMonths === preset.months;
                return (
                  <button
                    key={preset.months}
                    type="button"
                    onClick={() => handleSelectDuration(preset.months)}
                    className={`py-2 px-2 rounded-xl text-xs font-extrabold border-2 transition-colors cursor-pointer ${
                      active
                        ? "bg-[#FF5A5F] border-[#FF5A5F] text-white"
                        : "bg-stone-50 dark:bg-[#1D2130] border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs text-stone-500 dark:text-stone-400 shrink-0">
                Custom bulan:
              </span>
              <input
                type="number"
                min={1}
                max={36}
                value={durationMonths}
                onChange={(e) =>
                  handleSelectDuration(parseInt(e.target.value, 10) || 1)
                }
                aria-label="Custom jumlah bulan"
                className="w-20 px-2.5 py-1.5 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
              />
              <span className="text-xs text-stone-400">bulan (1–36)</span>
            </div>
          </div>

          {/* Payment-specific Options */}
          {template === "payment_success" && (
            <div className="space-y-3.5 pt-2 border-t border-stone-100 dark:border-[#343B54]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="amount-idr"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300"
                  >
                    Nominal Bayar (IDR)
                  </label>
                  <input
                    id="amount-idr"
                    type="number"
                    min={0}
                    step={1000}
                    value={amountIdr}
                    onChange={(e) =>
                      setAmountIdr(Math.max(0, parseInt(e.target.value, 10) || 0))
                    }
                    className="w-full px-3 py-2 rounded-xl text-sm font-bold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
                  />
                  <p className="text-[11px] text-stone-400">
                    Tampil: <strong className="text-stone-600 dark:text-stone-300">{formatIdr(amountIdr)}</strong>
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="payment-method"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300"
                  >
                    Metode Pembayaran
                  </label>
                  <div className="relative">
                    <select
                      id="payment-method"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F] cursor-pointer"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="invoice-number"
                  className="block text-xs font-bold text-stone-700 dark:text-stone-300"
                >
                  Nomor Invoice
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="invoice-number"
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl text-xs font-mono font-bold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
                  />
                  <button
                    type="button"
                    onClick={() => setInvoiceNumber(generateInvoiceNumber())}
                    title="Generate nomor invoice baru"
                    className="p-2 rounded-xl border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F] hover:text-[#FF5A5F] cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Pengirim (From) */}
          <div className="space-y-1.5 pt-2 border-t border-stone-100 dark:border-[#343B54]">
            <label
              htmlFor="email-from"
              className="block text-xs font-bold text-stone-700 dark:text-stone-300"
            >
              Pengirim (From @kawanmandarin.com)
            </label>
            <input
              id="email-from"
              type="text"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              placeholder="Kawan Mandarin <notifikasi@kawanmandarin.com>"
              className="w-full px-3 py-2 rounded-xl text-xs font-medium border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F]"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {SENDER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setFromEmail(preset.value)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    fromEmail === preset.value
                      ? "bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900"
                      : "bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-stone-400 leading-relaxed">
              Pastikan domain <strong>kawanmandarin.com</strong> sudah terverifikasi (DKIM/SPF) di dashboard Resend agar email bisa dikirim dari alamat ini.
            </p>
          </div>

          {/* Computed Expiry Summary */}
          <div className="rounded-xl bg-stone-50 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] p-3 flex items-center gap-2.5 text-xs">
            <Calendar className="w-4 h-4 text-[#FF5A5F] shrink-0" />
            <div className="text-stone-600 dark:text-stone-300">
              {template === "payment_success" ? (
                <>
                  Simulasi masa aktif:{" "}
                  <strong className="text-stone-900 dark:text-stone-100">
                    hingga {formatDateIdWib(computedDates.expiresAt, false)}
                  </strong>
                </>
              ) : (
                <>
                  Simulasi berakhir besok:{" "}
                  <strong className="text-stone-900 dark:text-stone-100">
                    {formatDateIdWib(computedDates.expiresAt, false)} (H-1)
                  </strong>
                </>
              )}
            </div>
          </div>

          {/* Toggle [TEST] tag */}
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeTestTag}
              onChange={(e) => setIncludeTestTag(e.target.checked)}
              className="w-4 h-4 rounded accent-[#FF5A5F]"
            />
            <span className="text-xs font-semibold text-stone-600 dark:text-stone-300">
              Tambahkan prefix <code className="px-1 py-0.5 rounded bg-stone-100 dark:bg-[#1D2130] text-[11px]">[TEST]</code> di subject email
            </span>
          </label>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={sending || !resendConfigured}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-extrabold transition-colors shadow-xs cursor-pointer"
          >
            {sending ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Mengirim Email...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Kirim Test Email Sekarang
              </>
            )}
          </button>
        </form>

        {/* Right: Live Email Preview */}
        <div className="lg:col-span-7 bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] overflow-hidden shadow-xs">
          {/* Preview Toolbar */}
          <div className="px-4 py-3 border-b border-stone-200 dark:border-[#343B54] flex flex-wrap items-center justify-between gap-2 bg-stone-50/70 dark:bg-[#1D2130]/60">
            <div className="space-y-0.5 min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Live Preview Email
              </p>
              <p className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                {livePreview.subject}
              </p>
            </div>
            <div className="flex items-center gap-1 bg-stone-200/70 dark:bg-[#1D2130] p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setPreviewViewport("desktop")}
                title="Tampilan Desktop"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  previewViewport === "desktop"
                    ? "bg-white dark:bg-[#262B3D] text-stone-900 dark:text-stone-100 shadow-xs"
                    : "text-stone-500 dark:text-stone-400"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport("mobile")}
                title="Tampilan Mobile"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  previewViewport === "mobile"
                    ? "bg-white dark:bg-[#262B3D] text-stone-900 dark:text-stone-100 shadow-xs"
                    : "text-stone-500 dark:text-stone-400"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
            </div>
          </div>

          {/* Email Metadata Bar */}
          <div className="px-4 py-2.5 border-b border-stone-100 dark:border-[#343B54] text-xs space-y-1 bg-white dark:bg-[#262B3D]">
            <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
              <span className="font-bold w-12 shrink-0">From:</span>
              <span className="text-stone-800 dark:text-stone-200 truncate">
                {fromEmail}
              </span>
            </div>
            <div className="flex items-center gap-2 text-stone-500 dark:text-stone-400">
              <span className="font-bold w-12 shrink-0">To:</span>
              <span className="text-stone-800 dark:text-stone-200 truncate">
                {toEmail.trim() || "(belum diisi)"}
              </span>
            </div>
          </div>

          {/* Sandboxed Iframe Preview */}
          <div className="bg-stone-100 dark:bg-[#141722] p-4 flex justify-center">
            <iframe
              title="Preview Template Email Membership"
              srcDoc={livePreview.html}
              sandbox=""
              className={`bg-white rounded-xl border border-stone-200 dark:border-[#343B54] transition-all duration-200 ${
                previewViewport === "mobile"
                  ? "w-[390px] max-w-full h-[680px]"
                  : "w-full h-[680px]"
              }`}
            />
          </div>
        </div>
      </div>

      {/* Session Send History */}
      {history.length > 0 && (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-stone-100 dark:border-[#343B54] flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#FF5A5F]" />
              Riwayat Test Pengiriman (Sesi Ini)
            </h2>
            <span className="text-xs font-bold text-stone-400">
              {history.length} pengiriman
            </span>
          </div>
          <div className="divide-y divide-stone-100 dark:divide-[#343B54]">
            {history.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                        item.status === "success"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                          : "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {item.status === "success" ? "Terkirim" : "Gagal"}
                    </span>
                    <span className="font-bold text-stone-800 dark:text-stone-100">
                      {item.template === "payment_success"
                        ? "Pembayaran & Invoice"
                        : "Reminder H-1"}
                    </span>
                    <span className="text-stone-400">
                      · {item.durationMonths} Bulan · ke{" "}
                      <strong className="text-stone-700 dark:text-stone-200">
                        {item.to}
                      </strong>
                    </span>
                  </div>
                  {item.errorMessage ? (
                    <p className="text-rose-600 dark:text-rose-400">
                      {item.errorMessage}
                    </p>
                  ) : (
                    <p className="text-stone-400 truncate">
                      {item.subject}
                      {item.resendId ? ` · Resend ID: ${item.resendId}` : ""}
                    </p>
                  )}
                </div>
                <span className="text-[11px] text-stone-400 shrink-0 tabular-nums">
                  {new Date(item.sentAt).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
