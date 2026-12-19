"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { AdminVideoEditor } from "@/components/AdminVideoEditor";
import type {
  MandarinCaption,
  MandarinSection,
  MandarinVideo,
} from "@/types/mandarin";

export default function AdminEditVideoPage() {
  const params = useParams<{ id: string }>();
  const videoId = params?.id;
  const { isAdmin, loading: authLoading } = useAuth();

  const [loading, setLoading] = useState(true);
  const [video, setVideo] = useState<MandarinVideo | null>(null);
  const [sections, setSections] = useState<MandarinSection[]>([]);
  const [captions, setCaptions] = useState<MandarinCaption[]>([]);

  useEffect(() => {
    if (authLoading || !isAdmin || !videoId) {
      if (!authLoading) setLoading(false);
      return;
    }

    fetch(`/api/admin/videos/${videoId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.video) {
          setVideo(json.video);
          setSections(json.sections ?? []);
          setCaptions(json.captions ?? []);
        }
      })
      .finally(() => setLoading(false));
  }, [authLoading, isAdmin, videoId]);

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5">
        <div className="h-9 w-64 bg-stone-200 dark:bg-[#262B3D] rounded-2xl animate-pulse" />
        <div className="h-56 bg-stone-200/80 dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
        <div className="h-44 bg-stone-200/80 dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Akses Ditolak
        </h1>
        <Link
          href="/admin"
          className="inline-block px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white text-sm font-extrabold"
        >
          Kembali
        </Link>
      </div>
    );
  }

  if (!video) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="text-xl font-extrabold text-stone-900 dark:text-stone-100">
          Video tidak ditemukan
        </h1>
        <Link
          href="/admin"
          className="inline-block px-4 py-2 rounded-2xl bg-[#FF5A5F] text-white text-sm font-extrabold"
        >
          Kembali ke Panel Admin
        </Link>
      </div>
    );
  }

  return (
    <AdminVideoEditor
      mode="edit"
      initialVideo={video}
      initialSections={sections}
      initialCaptions={captions}
    />
  );
}
