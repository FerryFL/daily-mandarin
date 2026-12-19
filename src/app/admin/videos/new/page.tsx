"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { AdminVideoEditor } from "@/components/AdminVideoEditor";

function NewVideoContent() {
  const { isAdmin, loading } = useAuth();
  const searchParams = useSearchParams();

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-64 bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
          Akses Ditolak
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Halaman ini hanya bisa diakses oleh Admin.
        </p>
        <Link
          href="/admin"
          className="inline-block px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-sm font-semibold"
        >
          Kembali
        </Link>
      </div>
    );
  }

  const requestId = searchParams.get("requestId");
  const youtubeUrl = searchParams.get("url") ?? "";
  const title = searchParams.get("title") ?? "";
  const category = searchParams.get("category") ?? "";

  return (
    <AdminVideoEditor
      mode="create"
      prefill={
        requestId || youtubeUrl || title
          ? {
              requestId,
              youtubeUrl,
              title,
              category: category || "Drama",
            }
          : undefined
      }
    />
  );
}

export default function AdminNewVideoPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 py-12">
          <div className="h-64 bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
        </div>
      }
    >
      <NewVideoContent />
    </Suspense>
  );
}
