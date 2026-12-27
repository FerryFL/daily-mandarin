import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail, Shield } from "lucide-react";

export const metadata: Metadata = {
  title: "Kebijakan Privasi — Kawan Mandarin",
  description:
    "Kebijakan Privasi Kawan Mandarin mengenai pengumpulan, penggunaan, penyimpanan data pengguna, dan layanan pihak ketiga.",
};

const CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@kawanmandarin.com";
const LAST_UPDATED = "28 Desember 2026";

export default function PrivacyPolicyPage() {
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
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900 dark:text-stone-100">
              Kebijakan Privasi
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Privacy Policy · Terakhir diperbarui: {LAST_UPDATED}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <article className="bg-white dark:bg-[#262B3D] rounded-3xl border-2 border-stone-200 dark:border-[#343B54] p-5 sm:p-7 space-y-6 text-sm text-stone-700 dark:text-stone-300 leading-relaxed shadow-xs">
        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            1. Pendahuluan
          </h2>
          <p>
            <strong>Kawan Mandarin</strong> berkomitmen menjaga privasi dan
            keamanan data pribadi pengguna. Kebijakan Privasi ini menjelaskan
            data apa saja yang kami kumpulkan, bagaimana kami menggunakannya,
            serta hak kamu atas data tersebut saat menggunakan situs dan layanan
            pembelajaran kami.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            2. Data yang Kami Kumpulkan
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Informasi Akun (Google Sign-In):</strong> Jika kamu memilih
              masuk menggunakan Google, kami menerima nama tampilan, alamat
              email, dan URL foto profil dari akun Google kamu untuk membuat dan
              mengelola profil di Kawan Mandarin.
            </li>
            <li>
              <strong>Data Aktivitas Belajar:</strong> Kosakata &amp; video yang
              kamu simpan (bookmark), progres latihan, skor, streak harian,
              gems, riwayat flashcard, serta preferensi tampilan (versi HSK,
              tema gelap/terang, dan bahasa).
            </li>
            <li>
              <strong>Masukan &amp; Permintaan Video:</strong> Isi laporan
              koreksi caption, feedback, atau permintaan video yang kamu kirim
              secara sukarela.
            </li>
            <li>
              <strong>Penyimpanan Lokal Browser (Cookies / LocalStorage):</strong>{" "}
              Digunakan untuk menjaga sesi login tetap aktif serta menyimpan
              preferensi tampilan di perangkat kamu.
            </li>
          </ul>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Kamu tetap dapat mengakses sebagian besar fitur belajar sebagai tamu
            (tanpa login), di mana tidak ada data pribadi akun yang kami simpan
            di server.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            3. Cara Kami Menggunakan Data
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              Menyinkronkan progres belajar, bookmark kosakata, flashcard, dan
              streak di berbagai perangkat.
            </li>
            <li>
              Menampilkan papan peringkat (leaderboard) dan profil belajar
              sesuai aktivitas pengguna.
            </li>
            <li>
              Meningkatkan akurasi materi belajar, caption, dan stabilitas
              layanan.
            </li>
          </ul>
          <p>
            Kami <strong>tidak pernah menjual</strong> data pribadi pengguna
            kepada pihak ketiga mana pun.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            4. Layanan Pihak Ketiga &amp; YouTube API Services
          </h2>
          <p>
            Kawan Mandarin menggunakan layanan pihak ketiga berikut untuk
            menjalankan fungsi inti platform:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>YouTube IFrame Player API:</strong> Pemutaran video
              YouTube di Kawan Mandarin menggunakan pemutar resmi YouTube. Saat
              kamu memutar video, interaksi tersebut tunduk pada{" "}
              <a
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#FF5A5F] hover:underline"
              >
                YouTube Terms of Service
              </a>{" "}
              dan{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#FF5A5F] hover:underline"
              >
                Google Privacy Policy
              </a>
              .
            </li>
            <li>
              <strong>Google OAuth:</strong> Digunakan khusus untuk proses
              autentikasi masuk akun secara aman.
            </li>
            <li>
              <strong>Infrastruktur Cloud &amp; Database:</strong> Data akun dan
              progres belajar disimpan pada layanan database terenkripsi
              (PostgreSQL / Supabase).
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            5. Hak Pengguna &amp; Penghapusan Akun / Data
          </h2>
          <p>
            Kamu berhak meminta akses, koreksi, atau{" "}
            <strong>penghapusan permanen</strong> akun beserta seluruh data
            progres belajar kamu kapan saja. Untuk mengajukan penghapusan akun
            atau pertanyaan privasi, kirim email dari alamat email akun kamu ke:
          </p>
          <a
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
              "[Kawan Mandarin] Permintaan Hapus Akun / Privasi"
            )}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[#FF5A5F] font-extrabold text-xs sm:text-sm hover:bg-rose-100 dark:hover:bg-rose-950/60 transition-colors"
          >
            <Mail className="w-4 h-4 shrink-0" />
            {CONTACT_EMAIL}
          </a>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Permintaan penghapusan akun akan kami proses maksimal dalam 7 hari
            kerja.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base sm:text-lg font-extrabold text-stone-900 dark:text-stone-100">
            6. Perubahan Kebijakan
          </h2>
          <p>
            Kami dapat memperbarui Kebijakan Privasi ini sewaktu-waktu seiring
            perkembangan fitur. Perubahan terbaru akan ditampilkan di halaman
            ini beserta tanggal pembaruannya.
          </p>
        </section>

        <div className="pt-4 border-t border-stone-200 dark:border-[#343B54] flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="text-stone-500 dark:text-stone-400">
            Lihat juga kebijakan hak cipta kami:
          </span>
          <Link
            href="/dmca"
            className="font-extrabold text-[#FF5A5F] hover:underline"
          >
            Ketentuan Layanan &amp; DMCA Takedown →
          </Link>
        </div>
      </article>
    </div>
  );
}
