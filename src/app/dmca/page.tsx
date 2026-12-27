import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, Mail, Scale } from "lucide-react";

export const metadata: Metadata = {
  title: "Ketentuan Layanan & DMCA Takedown — Kawan Mandarin",
  description:
    "Ketentuan penggunaan layanan, kebijakan hak cipta, atribusi data kamus, dan prosedur DMCA Takedown Kawan Mandarin.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@kawanmandarin.com";
const LAST_UPDATED = "28 Desember 2026";

export default function DmcaPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-stone-500 dark:text-stone-400 hover:text-[#FF5A5F] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Kembali ke Beranda
        </Link>
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#FF5A5F]/15 text-[#FF5A5F] flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
              Ketentuan Layanan &amp; DMCA
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Terms of Service &amp; Copyright Takedown Policy · Terakhir
              diperbarui: {LAST_UPDATED}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <article className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-7 space-y-6 text-sm text-stone-700 dark:text-stone-300 leading-relaxed shadow-xs">
        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            1. Tujuan Edukasi &amp; Sumber Video
          </h2>
          <p>
            <strong>Kawan Mandarin</strong> adalah platform pembelajaran bahasa
            Mandarin interaktif yang menyediakan bantuan belajar berupa
            segmentasi Hanzi, Pinyin, klasifikasi kosakata HSK, terjemahan
            Bahasa Indonesia, flashcard, dan latihan kalimat.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Semua video YouTube di platform ini diputar langsung melalui{" "}
              <strong>YouTube Official IFrame Player API</strong> yang
              disediakan secara publik oleh YouTube.
            </li>
            <li>
              Kawan Mandarin <strong>tidak</strong> meng-host ulang, menjual,
              atau menyediakan fitur pengunduhan file video pihak ketiga.
              Seluruh hak cipta video, penayangan (views), serta iklan tetap
              dimiliki sepenuhnya oleh kreator dan pemegang hak cipta asli di
              YouTube.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            2. Kebijakan Hak Cipta &amp; Prosedur DMCA Takedown
          </h2>
          <p>
            Kami menghormati hak kekayaan intelektual para kreator dan pemegang
            hak cipta. Jika kamu adalah pemilik hak cipta (atau perwakilan resmi
            yang berwenang) dan ingin video, thumbnail, atau transkrip belajar
            terkait konten kamu dihapus dari Kawan Mandarin, silakan kirimkan
            permintaan penghapusan (<em>Takedown Notice</em>) kepada kami.
          </p>

          <div className="rounded-2xl bg-[#F8F7F5] dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] p-4 space-y-2 text-xs sm:text-sm">
            <p className="font-extrabold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#FF5A5F]" />
              Informasi yang perlu dicantumkan (ID / EN):
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Nama lengkap &amp; kontak (email/organisasi) pemilik hak cipta
                atau perwakilan resmi.
              </li>
              <li>
                URL halaman di Kawan Mandarin dan/atau URL video YouTube yang
                dimaksud.
              </li>
              <li>
                Pernyataan singkat bahwa kamu adalah pemilik hak cipta atau
                berwenang bertindak atas nama pemilik hak cipta.
              </li>
            </ul>
          </div>

          <p>
            Kirimkan permintaan ke email berikut—kami berkomitmen merespons dan
            menghapus konten terkait dalam waktu{" "}
            <strong>3–5 hari kerja</strong>:
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
                "[DMCA Takedown Request] Kawan Mandarin"
              )}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[#FF5A5F] font-extrabold text-xs sm:text-sm hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors"
            >
              <Mail className="w-4 h-4 shrink-0" />
              {CONTACT_EMAIL}
            </a>
            <Link
              href="/feedback"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 font-extrabold text-xs sm:text-sm hover:border-[#FF5A5F]/60 transition-colors"
            >
              Atau lewat halaman Feedback
            </Link>
          </div>
        </section>

        <section className="space-y-2 rounded-2xl bg-stone-50 dark:bg-[#1D2130]/70 border border-stone-200/80 dark:border-[#343B54] p-4 text-xs sm:text-sm">
          <h2 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100">
            English Summary — Copyright &amp; DMCA Notice
          </h2>
          <p>
            Kawan Mandarin is an educational language-learning tool. All YouTube
            videos are embedded directly via the official YouTube IFrame Player
            API; we do not host, re-upload, or sell third-party video files. If
            you are a copyright owner and wish to have any embedded video or
            associated study transcript removed from our catalog, please email{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
                "[DMCA Takedown Request] Kawan Mandarin"
              )}`}
              className="font-extrabold text-[#FF5A5F] hover:underline"
            >
              {CONTACT_EMAIL}
            </a>{" "}
            with the relevant URL(s). Valid requests are processed and removed
            within <strong>3–5 business days</strong>.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            3. Ketentuan Penggunaan &amp; Akurasi Materi
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Caption, Pinyin, dan terjemahan disediakan sebagai alat bantu
              belajar dan sebagian dihasilkan secara otomatis sehingga dapat
              mengandung ketidakakuratan.
            </li>
            <li>
              Pengguna dilarang menyalahgunakan platform, melakukan spam, atau
              menggunakan nama/konten profil yang melanggar hukum.
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            4. Atribusi Data Kamus
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400">
            Data kosakata dan definisi Mandarin sebagian mengacu pada daftar
            kosakata standar HSK serta sumber kamus terbuka seperti{" "}
            <strong>CC-CEDICT</strong> yang dilisensikan di bawah{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#FF5A5F] hover:underline"
            >
              Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0)
            </a>
            .
          </p>
        </section>

        <div className="pt-4 border-t border-stone-200 dark:border-[#343B54] flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="text-stone-500 dark:text-stone-400">
            Ingin tahu bagaimana kami mengelola data kamu?
          </span>
          <Link
            href="/privacy"
            className="font-extrabold text-[#FF5A5F] hover:underline"
          >
            Baca Kebijakan Privasi →
          </Link>
        </div>
      </article>
    </div>
  );
}
