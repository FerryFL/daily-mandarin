"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Edit3,
  ExternalLink,
  Film,
  Plus,
  ShieldAlert,
  Trash2,
  Eye,
  EyeOff,
  Inbox,
  CheckCircle2,
  XCircle,
  Sparkles,
  Download,
  Youtube,
  Clock,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { usePreferences } from "@/components/PreferencesProvider";
import { useToast } from "@/components/ToastProvider";
import { HskBadge } from "@/components/HskBadge";
import type {
  MandarinVideo,
  MandarinVideoRequest,
  VideoRequestStatus,
} from "@/types/mandarin";

export default function AdminDashboardPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { t } = usePreferences();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"videos" | "requests">("videos");
  const [videos, setVideos] = useState<MandarinVideo[]>([]);
  const [requests, setRequests] = useState<MandarinVideoRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    Promise.all([
      fetch("/api/admin/videos")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/requests")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
    ])
      .then(([vidJson, reqJson]) => {
        if (Array.isArray(vidJson.data)) setVideos(vidJson.data);
        if (Array.isArray(reqJson.data)) setRequests(reqJson.data);
      })
      .finally(() => setLoading(false));
  }, [authLoading, isAdmin]);

  const pendingRequestCount = requests.filter(
    (r) => r.status === "pending"
  ).length;

  const handleTogglePublish = async (video: MandarinVideo) => {
    const nextVal = !video.is_published;
    const res = await fetch(`/api/admin/videos/${video.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_published: nextVal }),
    });

    if (res.ok) {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id ? { ...v, is_published: nextVal } : v
        )
      );
      toast.success(
        nextVal
          ? `"${video.title}" dipublikasikan ke beranda!`
          : `"${video.title}" diubah menjadi Draft.`
      );
    } else {
      toast.error("Gagal mengubah status publikasi video.");
    }
  };

  const handleDelete = async (video: MandarinVideo) => {
    const ok = window.confirm(
      `Yakin hapus "${video.title}" beserta semua section dan caption-nya?`
    );
    if (!ok) return;

    const res = await fetch(`/api/admin/videos/${video.id}`, {
      method: "DELETE",
    });

    if (res.ok) {
      setVideos((prev) => prev.filter((v) => v.id !== video.id));
      toast.success(`"${video.title}" berhasil dihapus.`);
    } else {
      toast.error("Gagal menghapus video.");
    }
  };

  const handleUpdateRequestStatus = async (
    reqItem: MandarinVideoRequest,
    status: VideoRequestStatus
  ) => {
    const res = await fetch(`/api/requests/${reqItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });

    if (res.ok) {
      setRequests((prev) =>
        prev.map((r) => (r.id === reqItem.id ? { ...r, status } : r))
      );
      toast.success(
        status === "approved"
          ? "Request ditandai selesai."
          : status === "rejected"
          ? "Request ditandai ditolak."
          : "Request dikembalikan ke menunggu."
      );
    } else {
      toast.error("Gagal memperbarui status request.");
    }
  };

  const handleDeleteRequest = async (reqItem: MandarinVideoRequest) => {
    const ok = window.confirm(`Hapus request "${reqItem.title}"?`);
    if (!ok) return;

    const res = await fetch(`/api/requests/${reqItem.id}`, {
      method: "DELETE",
    });

    if (res.ok) {
      setRequests((prev) => prev.filter((r) => r.id !== reqItem.id));
      toast.success("Request berhasil dihapus.");
    } else {
      toast.error("Gagal menghapus request.");
    }
  };

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <div className="h-8 w-56 bg-stone-200 dark:bg-[#262B3D] rounded-2xl animate-pulse" />
        <div className="h-48 bg-white dark:bg-[#262B3D] rounded-3xl border border-stone-200 dark:border-[#343B54] animate-pulse" />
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
          {t.adminOnlyTitle}
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
          {user
            ? `${t.adminPromotePrefix} ${user.email} ${t.adminPromoteSuffix}`
            : t.adminSignInPrompt}
        </p>
        {user && (
          <pre className="text-left text-xs bg-stone-900 text-emerald-300 p-4 rounded-2xl overflow-x-auto">
            {`update public.mandarin_user\nset role = 'admin'\nwhere email = '${user.email}';`}
          </pre>
        )}
        <div className="pt-2">
          <Link
            href={user ? "/" : "/login"}
            className="inline-flex items-center px-5 py-2.5 rounded-2xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500"
          >
            {user ? t.backHome : t.signInWithGoogle}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-stone-900 dark:text-stone-100">
            {t.adminTitle}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            {t.adminSubtitle}
          </p>
        </div>
        <Link
          href="/admin/videos/new"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500 transition-colors shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.addNewVideo}
        </Link>
      </div>

      {/* Tabs: Videos & User Requests */}
      <div className="flex items-center gap-2 border-b border-stone-200 dark:border-[#343B54] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("videos")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "videos"
              ? "bg-[#FF5A5F] text-white shadow-xs"
              : "bg-stone-100 dark:bg-[#262B3D] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
          }`}
        >
          <Film className="w-4 h-4" />
          Daftar Video
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
              activeTab === "videos"
                ? "bg-white/20 text-white"
                : "bg-stone-200 dark:bg-[#1D2130] text-stone-600 dark:text-stone-400"
            }`}
          >
            {videos.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("requests")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "requests"
              ? "bg-[#FF5A5F] text-white shadow-xs"
              : "bg-stone-100 dark:bg-[#262B3D] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
          }`}
        >
          <Inbox className="w-4 h-4" />
          Request User
          {pendingRequestCount > 0 ? (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                activeTab === "requests"
                  ? "bg-white text-[#FF5A5F]"
                  : "bg-[#FF5A5F] text-white"
              }`}
            >
              {pendingRequestCount} baru
            </span>
          ) : (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                activeTab === "requests"
                  ? "bg-white/20 text-white"
                  : "bg-stone-200 dark:bg-[#1D2130] text-stone-600 dark:text-stone-400"
              }`}
            >
              {requests.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Videos List */}
      {activeTab === "videos" ? (
        videos.length === 0 ? (
          <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-3">
            <Film className="w-10 h-10 text-stone-400 mx-auto" />
            <p className="font-bold text-stone-800 dark:text-stone-100">
              {t.noVideosAdmin}
            </p>
            <p className="text-sm text-stone-500 dark:text-stone-400">
              {t.noVideosAdminDesc}
            </p>
            <Link
              href="/admin/videos/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold hover:bg-rose-500"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addFirstVideo}
            </Link>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] overflow-hidden shadow-xs">
            <div className="divide-y divide-stone-100 dark:divide-[#343B54]">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-stone-50/70 dark:hover:bg-[#1D2130]/50 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <HskBadge
                        level={v.hsk_level}
                        maxLevel={v.hsk_level_max}
                        size="xs"
                      />
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300">
                        {v.source_type === "youtube" ? "YouTube" : "MP4 Upload"}
                      </span>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          v.is_published
                            ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                            : "bg-stone-100 dark:bg-stone-800 text-stone-500"
                        }`}
                      >
                        {v.is_published ? t.published : t.draft}
                      </span>
                    </div>
                    <h2 className="font-bold text-stone-900 dark:text-stone-100 truncate">
                      {v.title}
                    </h2>
                    <p className="text-xs text-stone-400 truncate">
                      /{v.slug} · {v.category}
                      {v.series ? ` · ${v.series}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Link
                      href={`/watch/${v.slug || v.id}`}
                      title="Buka halaman belajar"
                      className="p-2 rounded-xl text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#1D2130]"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleTogglePublish(v)}
                      title={v.is_published ? "Jadikan Draft" : "Publikasikan"}
                      className="p-2 rounded-xl text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#1D2130] cursor-pointer"
                    >
                      {v.is_published ? (
                        <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                    <Link
                      href={`/admin/videos/${v.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-900 dark:bg-[#1D2130] dark:border dark:border-[#343B54] text-white text-xs font-bold hover:opacity-90"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {t.edit}
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      title="Hapus video"
                      className="p-2 rounded-xl text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      ) : /* Tab 2: User Video Requests Queue */
      requests.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-2">
          <Inbox className="w-10 h-10 text-stone-400 mx-auto" />
          <p className="font-bold text-stone-800 dark:text-stone-100">
            Belum ada request video dari user
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Saat user mengirim link YouTube atau drama China dari beranda, daftarnya akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((reqItem) => {
            const thumb = reqItem.youtube_id
              ? `https://img.youtube.com/vi/${reqItem.youtube_id}/mqdefault.jpg`
              : null;
            const generateHref = `/admin/videos/new?requestId=${encodeURIComponent(
              reqItem.id
            )}&url=${encodeURIComponent(
              reqItem.youtube_url
            )}&title=${encodeURIComponent(
              reqItem.title
            )}&category=${encodeURIComponent(reqItem.category)}`;
            const downsubHref = `https://downsub.com/?url=${encodeURIComponent(
              reqItem.youtube_url
            )}`;

            return (
              <div
                key={reqItem.id}
                className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-4 flex flex-col md:flex-row gap-4 shadow-xs"
              >
                {/* Thumbnail */}
                {thumb && (
                  <a
                    href={reqItem.youtube_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 w-full md:w-44 aspect-video rounded-xl overflow-hidden bg-stone-900 relative group"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={thumb}
                      alt={reqItem.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </a>
                )}

                {/* Request Info */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        reqItem.status === "pending"
                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                          : reqItem.status === "approved"
                          ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                          : "bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400"
                      }`}
                    >
                      {reqItem.status === "pending" ? (
                        <>
                          <Clock className="w-3 h-3" />
                          Menunggu
                        </>
                      ) : reqItem.status === "approved" ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          Selesai
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3 h-3" />
                          Ditolak
                        </>
                      )}
                    </span>

                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300">
                      {reqItem.category}
                    </span>

                    <span className="text-[11px] text-stone-400">
                      oleh{" "}
                      <strong className="text-stone-600 dark:text-stone-300">
                        {reqItem.user_name || reqItem.user_email || "Pengguna"}
                      </strong>{" "}
                      ·{" "}
                      {new Date(reqItem.created_at).toLocaleDateString("id-ID", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                      {reqItem.title}
                    </h3>
                    <a
                      href={reqItem.youtube_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-[#FF5A5F] hover:underline break-all"
                    >
                      {reqItem.youtube_url}
                    </a>
                  </div>

                  {reqItem.notes && (
                    <p className="text-xs text-stone-600 dark:text-stone-300 bg-stone-50 dark:bg-[#1D2130] border border-stone-200/80 dark:border-[#343B54] rounded-xl px-3 py-2">
                      Catatan: {reqItem.notes}
                    </p>
                  )}

                  {/* Actions Row */}
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <Link
                      href={generateHref}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FF5A5F] hover:bg-rose-500 text-white text-xs font-bold transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Generate Video
                    </Link>

                    <a
                      href={downsubHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 text-xs font-bold transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#FF5A5F]" />
                      Cari SRT (DownSub)
                    </a>

                    <a
                      href={reqItem.youtube_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] border border-stone-200 dark:border-[#343B54] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F]/60 text-xs font-semibold transition-colors"
                    >
                      <Youtube className="w-3.5 h-3.5 text-[#FF5A5F]" />
                      YouTube
                    </a>

                    {reqItem.status !== "approved" && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateRequestStatus(reqItem, "approved")
                        }
                        title="Tandai selesai"
                        className="p-1.5 rounded-lg text-stone-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}

                    {reqItem.status !== "rejected" && (
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateRequestStatus(reqItem, "rejected")
                        }
                        title="Tolak request"
                        className="p-1.5 rounded-lg text-stone-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteRequest(reqItem)}
                      title="Hapus request"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
