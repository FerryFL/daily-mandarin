import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { GamificationProvider } from "@/components/GamificationProvider";
import { NavigationProgress } from "@/components/NavigationProgress";
import { PreferencesProvider } from "@/components/PreferencesProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Kawan Mandarin — Belajar Mandarin Tanpa Bosan lewat Drama & Video Asli",
  description:
    "Belajar bahasa Mandarin interaktif dari klip drama & video dengan caption Hanzi, Pinyin, arti Bahasa Indonesia, klasifikasi HSK 1–6, dan bookmark kosakata.",
  other: {
    google: "notranslate",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      translate="no"
      className="dark notranslate"
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased flex flex-col">
        <PreferencesProvider>
          <ToastProvider>
            <AuthProvider>
              <GamificationProvider>
                <Suspense fallback={null}>
                  <NavigationProgress />
                </Suspense>
                <Navbar />
                <main className="flex-1 pb-28 md:pb-0 md:pr-72 lg:pr-80">{children}</main>
              </GamificationProvider>
            </AuthProvider>
          </ToastProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}
