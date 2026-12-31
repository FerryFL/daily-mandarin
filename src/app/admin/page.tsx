"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Edit3,
  ExternalLink,
  Film,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Eye,
  EyeOff,
  Inbox,
  Layers,
  CheckCircle2,
  XCircle,
  Sparkles,
  Download,
  Youtube,
  Clock,
  ChevronLeft,
  ChevronRight,
  MessageSquareHeart,
  Clapperboard,
  Users,
  Mail,
  Search,
  X,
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

const ADMIN_VIDEOS_PER_PAGE = 10;

function getPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [
      1,
      "ellipsis",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }
  return [
    1,
    "ellipsis",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "ellipsis",
    totalPages,
  ];
}

interface AdminFeedbackItem {
  id: string;
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  video_id: string | null;
  video_title: string | null;
  category: "caption" | "translation" | "timing" | "other";
  timestamp_note: string | null;
  message: string;
  status: "open" | "resolved";
  created_at: string;
}

export default function AdminDashboardPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { t } = usePreferences();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"videos" | "requests" | "feedback">("videos");
  const [videos, setVideos] = useState<MandarinVideo[]>([]);
  const [requests, setRequests] = useState<MandarinVideoRequest[]>([]);
  const [feedbacks, setFeedbacks] = useState<AdminFeedbackItem[]>([]);
  const [defaultHomeCategory, setDefaultHomeCategory] = useState<string>("");
  const [defaultHomeSeries, setDefaultHomeSeries] = useState<string>("");
  const [savingDefaultFilter, setSavingDefaultFilter] = useState(false);
  const [videoSearch, setVideoSearch] = useState("");
  const [videoPage, setVideoPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchAdminData = useCallback(async (showToast = false) => {
    if (showToast) setRefreshing(true);
    try {
      const [vidJson, reqJson, fbJson, settingsJson] = await Promise.all([
        fetch("/api/admin/videos", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
        fetch("/api/requests", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
        fetch("/api/feedback", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
        fetch("/api/admin/settings", { cache: "no-store" })
          .then((r) =>
            r.ok
              ? r.json()
              : { default_home_series: null, default_home_category: null }
          )
          .catch(() => ({
            default_home_series: null,
            default_home_category: null,
          })),
      ]);

      if (Array.isArray(vidJson.data)) setVideos(vidJson.data);
      if (Array.isArray(reqJson.data)) setRequests(reqJson.data);
      if (Array.isArray(fbJson.data)) setFeedbacks(fbJson.data);
      setDefaultHomeCategory(settingsJson?.default_home_category || "");
      setDefaultHomeSeries(settingsJson?.default_home_series || "");

      if (showToast) {
        toast.success("Data panel admin berhasil diperbarui.");
      }
    } catch {
      if (showToast) {
        toast.error("Gagal memuat ulang data panel admin.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) {
      setLoading(false);
      return;
    }

    fetchAdminData(false);
  }, [authLoading, isAdmin, fetchAdminData]);

  const pendingRequestCount = requests.filter(
    (r) => r.status === "pending"
  ).length;
  const openFeedbackCount = feedbacks.filter((f) => f.status === "open").length;

  const availableCategories = Array.from(
    new Set(
      videos
        .map((v) => v.category?.trim())
        .filter((c): c is string => Boolean(c))
    )
  ).sort((a, b) => a.localeCompare(b));

  const availableSeries = Array.from(
    new Set(
      videos
        .filter((v) => {
          if (!defaultHomeCategory) return true;
          return (
            (v.category?.trim().toLowerCase() ?? "") ===
            defaultHomeCategory.trim().toLowerCase()
          );
        })
        .map((v) => v.series?.trim())
        .filter((s): s is string => Boolean(s))
    )
  ).sort((a, b) => a.localeCompare(b));

  const handleChangeDefaultCategory = async (nextCategory: string) => {
    setSavingDefaultFilter(true);
    setDefaultHomeCategory(nextCategory);
    setDefaultHomeSeries("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_home_category: nextCategory || null,
          default_home_series: null,
        }),
      });
      if (res.ok) {
        toast.success(
          nextCategory
            ? `Filter default Kategori diubah ke "${nextCategory}" (Serial/Film direset ke Semua)!`
            : "Filter default Home (Kategori & Serial/Film) diubah ke Semua."
        );
      } else {
        toast.error("Gagal menyimpan filter default Home.");
      }
    } catch {
      toast.error("Gagal menyimpan filter default Home.");
    } finally {
      setSavingDefaultFilter(false);
    }
  };

  const handleChangeDefaultSeries = async (nextSeries: string) => {
    setSavingDefaultFilter(true);
    setDefaultHomeSeries(nextSeries);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_home_series: nextSeries || null,
        }),
      });
      if (res.ok) {
        toast.success(
          nextSeries
            ? `Filter default Serial/Film diubah ke "${nextSeries}"!`
            : "Filter default Serial/Film diubah ke Semua."
        );
      } else {
        toast.error("Gagal menyimpan filter default Home.");
      }
    } catch {
      toast.error("Gagal menyimpan filter default Home.");
    } finally {
      setSavingDefaultFilter(false);
    }
  };

  const trimmedVideoSearch = videoSearch.trim().toLowerCase();
  const filteredVideos = trimmedVideoSearch
    ? videos.filter((v) => {
        const haystack = [
          v.title,
          v.slug,
          v.series || "",
          v.category || "",
          `hsk ${v.hsk_level}`,
          v.hsk_level_max ? `hsk ${v.hsk_level_max}` : "",
          v.is_published ? "published" : "draft",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(trimmedVideoSearch);
      })
    : videos;

  const totalVideoPages = Math.max(
    1,
    Math.ceil(filteredVideos.length / ADMIN_VIDEOS_PER_PAGE)
  );
  const safeVideoPage = Math.min(videoPage, totalVideoPages);
  const paginatedVideos = filteredVideos.slice(
    (safeVideoPage - 1) * ADMIN_VIDEOS_PER_PAGE,
    safeVideoPage * ADMIN_VIDEOS_PER_PAGE
  );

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

  const handleToggleDemo = async (video: MandarinVideo) => {
    const nextVal = !video.is_demo;
    const res = await fetch(`/api/admin/videos/${video.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_demo: nextVal }),
    });

    if (res.ok) {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id ? { ...v, is_demo: nextVal } : v
        )
      );
      toast.success(
        nextVal
          ? `"${video.title}" ditambahkan ke daftar video Demo!`
          : `Status Demo pada "${video.title}" dihapus.`
      );
    } else {
      toast.error("Gagal mengubah video Demo.");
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

  const handleToggleFeedbackStatus = async (item: AdminFeedbackItem) => {
    const nextStatus = item.status === "open" ? "resolved" : "open";
    const res = await fetch(`/api/feedback/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setFeedbacks((prev) =>
        prev.map((f) => (f.id === item.id ? { ...f, status: nextStatus } : f))
      );
      toast.success(
        nextStatus === "resolved"
          ? "Feedback ditandai selesai."
          : "Feedback dibuka kembali."
      );
    } else {
      toast.error("Gagal memperbarui status feedback.");
    }
  };

  const handleDeleteFeedback = async (item: AdminFeedbackItem) => {
    const ok = window.confirm("Hapus feedback ini?");
    if (!ok) return;
    const res = await fetch(`/api/feedback/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      setFeedbacks((prev) => prev.filter((f) => f.id !== item.id));
      toast.success("Feedback berhasil dihapus.");
    } else {
      toast.error("Gagal menghapus feedback.");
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

  const videoPagination =
    totalVideoPages > 1 ? (
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs font-bold text-stone-400 tabular-nums">
          Halaman {safeVideoPage} dari {totalVideoPages} ({filteredVideos.length} video)
        </p>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeVideoPage <= 1}
            onClick={() => setVideoPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold border border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] hover:text-[#FF5A5F] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <div className="flex items-center gap-1">
            {getPaginationItems(safeVideoPage, totalVideoPages).map(
              (item, idx) =>
                item === "ellipsis" ? (
                  <span
                    key={`ellipsis-${idx}`}
                    className="w-9 h-9 inline-flex items-center justify-center text-xs font-bold text-stone-400 select-none"
                  >
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setVideoPage(item)}
                    className={`w-9 h-9 inline-flex items-center justify-center rounded-xl text-xs font-extrabold tabular-nums transition-all cursor-pointer ${
                      item === safeVideoPage
                        ? "bg-[#FF5A5F] text-white shadow-xs"
                        : "bg-white dark:bg-[#262B3D] border border-stone-200 dark:border-[#343B54] text-stone-600 dark:text-stone-300 hover:border-[#FF5A5F] hover:text-[#FF5A5F]"
                    }`}
                  >
                    {item}
                  </button>
                )
            )}
          </div>

          <button
            type="button"
            disabled={safeVideoPage >= totalVideoPages}
            onClick={() =>
              setVideoPage((p) => Math.min(totalVideoPages, p + 1))
            }
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold border border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-700 dark:text-stone-200 hover:border-[#FF5A5F] hover:text-[#FF5A5F] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    ) : null;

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
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => fetchAdminData(true)}
            disabled={refreshing}
            title="Refresh data"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-800 dark:text-stone-100 hover:text-[#FF5A5F] disabled:opacity-60 text-sm font-bold transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Memuat..." : "Refresh"}
          </button>
          <Link
            href="/admin/emails"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-800 dark:text-stone-100 hover:text-[#FF5A5F] text-sm font-bold transition-colors shadow-xs"
          >
            <Mail className="w-4 h-4" />
            Test Email
          </Link>
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-800 dark:text-stone-100 hover:text-[#FF5A5F] text-sm font-bold transition-colors shadow-xs"
          >
            <Users className="w-4 h-4" />
            Pengguna
          </Link>
          <Link
            href="/admin/videos/bulk"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#262B3D] border-2 border-stone-200 dark:border-[#343B54] hover:border-[#FF5A5F] text-stone-800 dark:text-stone-100 hover:text-[#FF5A5F] text-sm font-bold transition-colors shadow-xs"
          >
            <Layers className="w-4 h-4" />
            Add Bulk
          </Link>
          <Link
            href="/admin/videos/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5A5F] text-white text-sm font-bold hover:bg-rose-500 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            {t.addNewVideo}
          </Link>
        </div>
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
          Video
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
          Request
          {pendingRequestCount > 0 ? (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                activeTab === "requests"
                  ? "bg-white text-[#FF5A5F]"
                  : "bg-[#FF5A5F] text-white"
              }`}
            >
              {pendingRequestCount}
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

        <button
          type="button"
          onClick={() => setActiveTab("feedback")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "feedback"
              ? "bg-[#FF5A5F] text-white shadow-xs"
              : "bg-stone-100 dark:bg-[#262B3D] text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-[#30364D]"
          }`}
        >
          <MessageSquareHeart className="w-4 h-4" />
          Feedback
          {openFeedbackCount > 0 ? (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                activeTab === "feedback"
                  ? "bg-white text-[#FF5A5F]"
                  : "bg-[#FF5A5F] text-white"
              }`}
            >
              {openFeedbackCount}
            </span>
          ) : (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                activeTab === "feedback"
                  ? "bg-white/20 text-white"
                  : "bg-stone-200 dark:bg-[#1D2130] text-stone-600 dark:text-stone-400"
              }`}
            >
              {feedbacks.length}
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
          <div className="space-y-4">
            {/* Default Home Filters Setting (Category + Series) */}
            {(availableCategories.length > 0 || availableSeries.length > 0) && (
              <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-200">
                  <Clapperboard className="w-4 h-4 text-[#FF5A5F] shrink-0" />
                  <span>Filter Default Home:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-stone-400">
                      Kategori:
                    </span>
                    <select
                      value={defaultHomeCategory}
                      disabled={savingDefaultFilter}
                      onChange={(e) => handleChangeDefaultCategory(e.target.value)}
                      aria-label="Filter default Kategori di Home Page"
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-800 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F] cursor-pointer disabled:opacity-60"
                    >
                      <option value="">Semua (Default)</option>
                      {availableCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-stone-400">
                      Serial / Film:
                    </span>
                    <select
                      value={defaultHomeSeries}
                      disabled={savingDefaultFilter}
                      onChange={(e) => handleChangeDefaultSeries(e.target.value)}
                      aria-label="Filter default Serial atau Film di Home Page"
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 border-stone-200 dark:border-[#343B54] bg-stone-50 dark:bg-[#1D2130] text-stone-800 dark:text-stone-100 focus:outline-none focus:border-[#FF5A5F] cursor-pointer disabled:opacity-60"
                    >
                      <option value="">Semua (Default)</option>
                      {availableSeries.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Search Box */}
            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={videoSearch}
                onChange={(e) => {
                  setVideoSearch(e.target.value);
                  setVideoPage(1);
                }}
                placeholder="Cari judul video, serial, kategori, slug, atau HSK..."
                aria-label="Cari video di admin"
                className="w-full pl-10 pr-24 py-2.5 rounded-2xl text-sm border-2 border-stone-200 dark:border-[#343B54] bg-white dark:bg-[#262B3D] text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#FF5A5F] shadow-xs transition-colors"
              />
              {videoSearch && (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-stone-400 tabular-nums">
                    {filteredVideos.length} hasil
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSearch("");
                      setVideoPage(1);
                    }}
                    title="Hapus pencarian"
                    className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-[#1D2130] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {videoPagination}

            {filteredVideos.length === 0 ? (
              <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-10 text-center space-y-2.5 shadow-xs">
                <Search className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="font-bold text-stone-800 dark:text-stone-100 text-sm">
                  Tidak ada video yang cocok dengan &ldquo;{videoSearch.trim()}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setVideoSearch("");
                    setVideoPage(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:text-[#FF5A5F] text-xs font-bold cursor-pointer"
                >
                  Reset Pencarian
                </button>
              </div>
            ) : (
            <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] overflow-hidden shadow-xs">
              <div className="divide-y divide-stone-100 dark:divide-[#343B54]">
                {paginatedVideos.map((v) => (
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
                      {v.is_demo && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                          <Sparkles className="w-3 h-3" />
                          Demo
                        </span>
                      )}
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
                    <button
                      type="button"
                      onClick={() => handleToggleDemo(v)}
                      title={
                        v.is_demo
                          ? "Hapus status video Demo"
                          : "Jadikan video Demo untuk pengunjung belum login"
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        v.is_demo
                          ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700"
                          : "bg-stone-100 dark:bg-[#1D2130] text-stone-500 dark:text-stone-400 hover:text-amber-600 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{v.is_demo ? "Demo Aktif" : "Set Demo"}</span>
                    </button>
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
            )}

            {videoPagination}
          </div>
        )
      ) : activeTab === "requests" ? (
        /* Tab 2: User Video Requests Queue */
        requests.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-2">
          <Inbox className="w-10 h-10 text-stone-400 mx-auto" />
          <p className="font-bold text-stone-800 dark:text-stone-100">
            Belum ada request
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Request video dari user akan muncul di sini.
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
                      Cari SRT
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
        )
      ) : feedbacks.length === 0 ? (
        <div className="bg-white dark:bg-[#262B3D] rounded-2xl border border-stone-200 dark:border-[#343B54] p-12 text-center space-y-2">
          <MessageSquareHeart className="w-10 h-10 text-stone-400 mx-auto" />
          <p className="font-bold text-stone-800 dark:text-stone-100">
            Belum ada feedback masuk
          </p>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Laporan koreksi caption dari pengguna akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {feedbacks.map((fb) => (
            <div
              key={fb.id}
              className={`bg-white dark:bg-[#262B3D] rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3 ${
                fb.status === "open"
                  ? "border-amber-200 dark:border-amber-800/60"
                  : "border-stone-200 dark:border-[#343B54] opacity-75"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      fb.status === "open"
                        ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                        : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                    }`}
                  >
                    {fb.status === "open" ? "Terbuka" : "Selesai"}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 dark:bg-[#1D2130] text-stone-600 dark:text-stone-300 uppercase">
                    {fb.category}
                  </span>
                  {fb.timestamp_note && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-rose-50 dark:bg-rose-950/40 text-[#FF5A5F]">
                      <Clock className="w-3 h-3" />
                      {fb.timestamp_note}
                    </span>
                  )}
                </div>

                <span className="text-[11px] text-stone-400">
                  {fb.user_name || "Anonim"} ·{" "}
                  {new Date(fb.created_at).toLocaleDateString("id-ID", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>

              {fb.video_title && (
                <p className="text-xs font-bold text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />
                  <span className="truncate">{fb.video_title}</span>
                </p>
              )}

              <p className="text-sm text-stone-800 dark:text-stone-100 whitespace-pre-wrap leading-relaxed">
                {fb.message}
              </p>

              <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-[#343B54]">
                {fb.video_id && (
                  <Link
                    href={`/admin/videos/${fb.video_id}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-900 dark:bg-[#1D2130] dark:border dark:border-[#343B54] text-white text-xs font-bold hover:opacity-90"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Video
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleFeedbackStatus(fb)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 dark:bg-[#1D2130] text-stone-700 dark:text-stone-200 hover:text-emerald-600 text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {fb.status === "open" ? "Tandai Selesai" : "Buka Lagi"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteFeedback(fb)}
                  title="Hapus feedback"
                  className="p-1.5 rounded-lg text-stone-400 hover:text-[#FF5A5F] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer ml-auto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
