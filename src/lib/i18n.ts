import type { DisplayLang } from "@/types/mandarin";

export const TRANSLATIONS = {
  en: {
    // Navbar
    tagline: "Watch · Tap Hanzi · Master! ✨",
    navBookmarks: "Bookmarks",
    navAdmin: "Admin",
    signIn: "Sign In",
    signOut: "Sign Out",
    toggleThemeLight: "Switch to Light Mode",
    toggleThemeDark: "Switch to Dark Mode",
    toggleLangTitle: "Switch Language (EN / ID)",

    // Home
    heroBadge: "Fun Mandarin Learning · HSK 1–6",
    heroTitle: "Watch Dramas, Tap Hanzi, Understand Instantly! 🎬✨",
    heroSubtitle:
      "Videos are split into bite-sized sections so you never feel overwhelmed. Tap any Hanzi word anytime to see Pinyin, English/Indonesian meaning, HSK level, and save to Bookmarks.",
    dbNotConnectedTitle: "Database Not Connected",
    dbNotConnectedDesc:
      "Make sure DATABASE_URL is set in .env, then run npm run db:push.",
    dbLoadErrorTitle: "Failed to load videos from database:",
    dbLoadErrorHint: "Run npm run db:push and npm run db:seed in your terminal.",

    // Catalog / Home Grid
    allLevels: "All Levels",
    searchPlaceholder: "Search drama or video...",
    emptyVideosTitle: "No matching videos yet 😅",
    emptyVideosDesc: "Try picking another HSK level or changing your search keyword.",
    startLearning: "Start Learning →",

    // Watch / VideoLearner
    backHome: "Back to Home",
    videoSaved: "Video Saved",
    saveVideo: "Save Video",
    play: "Play",
    pause: "Pause",
    replay: "Replay",
    pinyin: "Pinyin",
    meaning: "Meaning",
    autoPause: "Auto-Pause",
    sectionCompleted: "completed!",
    sectionCompletedHint:
      "Tap any Hanzi word below or in the transcript to inspect its meaning, HSK level, and save to Bookmarks.",
    nextSection: "Next Section",
    tapHanziHint: "Tap any Hanzi for meaning & Bookmark",
    listenSentence: "Listen",
    pickLineHint: "Pick a sentence or press play to start learning 🎬",
    chooseSection: "Choose Section",
    noCaptionsInSection: "No captions in this section yet.",
    toastLoginToSaveVideo: "Sign in with Google first to save videos!",
    toastVideoRemoved: "Video removed from Bookmarks",
    toastVideoSaved: "Video saved to Bookmarks! ⭐",
    toastWordRemoved: "removed from Bookmarks",
    toastWordSaved: "saved to Bookmarks! 🎉",

    // Word Detail Modal
    meaningLabel: "Meaning",
    noMeaningYet: "(No translation yet)",
    charBreakdown: "Character Breakdown",
    charsUnit: "chars",
    contextInVideo: "Sentence Context in Video",
    savedInBookmarks: "Saved in Bookmarks",
    saveToBookmarks: "Save to Bookmarks",
    signInToBookmark: "Sign In to Save Bookmark",
    listenPronunciation: "Listen to pronunciation",

    // Bookmarks Page
    bookmarksTitle: "My Bookmarks ⭐",
    bookmarksSubtitle:
      "Saved vocabulary complete with video sentence context — ready for Flashcards!",
    flashcardSoon: "Flashcards (Soon)",
    tabHanziWords: "Hanzi Words",
    tabSavedVideos: "Saved Videos",
    allCount: "All",
    emptyWordsTitle: "No saved vocabulary yet",
    emptyWordsDesc: "Tap any Hanzi word while watching a video to save it here.",
    startWatching: "Start Watching",
    emptySavedVideosTitle: "No saved videos yet",
    emptySavedVideosDesc: 'Click "Save Video" on a video page to bookmark it here.',
    continueLearning: "Continue Learning →",
    sourceVideo: "Source video",
    bookmarksGuestTitle: "Save Your Favorite Words & Videos ⭐",
    bookmarksGuestDesc:
      "Sign in with Google first to view your saved Hanzi vocabulary and sentence contexts.",
    signInWithGoogle: "Sign In with Google",

    // Login Page
    loginBadge: "Welcome to Daily Mandarin!",
    loginTitle: "Sign In to Save Your Progress",
    loginSubtitle:
      "Save your favorite Hanzi vocabulary with drama sentence context — just 1 click with Google.",
    continueWithGoogle: "Continue with Google",
    connectingGoogle: "Connecting to Google...",
    guestPrompt: "Want to try watching first?",
    continueAsGuest: "Continue as Guest →",

    // Admin Page
    adminOnlyTitle: "Admin Access Only",
    adminPromotePrefix: "Account",
    adminPromoteSuffix:
      "currently has regular user role. To make this account an Admin, run this query in your database:",
    adminSignInPrompt: "Please sign in with an Admin Google account to manage videos and captions.",
    adminTitle: "Admin Panel 🎬",
    adminSubtitle: "Manage drama videos, sections, SRT import, and HSK levels.",
    addNewVideo: "Add New Video",
    noVideosAdmin: "No videos yet",
    noVideosAdminDesc:
      "Start adding YouTube videos or upload MP4 files along with their SRT subtitles.",
    addFirstVideo: "Add First Video",
    edit: "Edit",
    published: "Published",
    draft: "Draft",
  },
  id: {
    // Navbar
    tagline: "Nonton · Klik Hanzi · Jago! ✨",
    navBookmarks: "Bookmark",
    navAdmin: "Admin",
    signIn: "Masuk",
    signOut: "Keluar",
    toggleThemeLight: "Ganti ke Mode Terang",
    toggleThemeDark: "Ganti ke Mode Gelap",
    toggleLangTitle: "Ganti Bahasa (EN / ID)",

    // Home
    heroBadge: "Belajar Mandarin Seru · HSK 1–6",
    heroTitle: "Nonton Drama, Klik Hanzi, Langsung Paham! 🎬✨",
    heroSubtitle:
      "Video dibagi per section pendek biar nggak kewalahan. Klik kata Hanzi kapan saja untuk lihat Pinyin, arti Bahasa Indonesia, level HSK, dan simpan ke Bookmark.",
    dbNotConnectedTitle: "Database Belum Terhubung",
    dbNotConnectedDesc:
      "Pastikan DATABASE_URL sudah diisi di .env lalu jalankan npm run db:push.",
    dbLoadErrorTitle: "Gagal memuat video dari database:",
    dbLoadErrorHint: "Jalankan npm run db:push dan npm run db:seed di terminal.",

    // Catalog / Home Grid
    allLevels: "Semua Level",
    searchPlaceholder: "Cari judul drama...",
    emptyVideosTitle: "Belum ada video yang cocok 😅",
    emptyVideosDesc: "Coba pilih level HSK lain atau ubah kata pencarianmu.",
    startLearning: "Mulai Belajar →",

    // Watch / VideoLearner
    backHome: "Kembali ke Beranda",
    videoSaved: "Video Tersimpan",
    saveVideo: "Simpan Video",
    play: "Putar",
    pause: "Pause",
    replay: "Ulangi",
    pinyin: "Pinyin",
    meaning: "Arti",
    autoPause: "Auto-Pause",
    sectionCompleted: "selesai!",
    sectionCompletedHint:
      "Klik kata Hanzi di bawah atau di transkrip untuk lihat arti, level HSK, & simpan ke Bookmark.",
    nextSection: "Lanjut Section",
    tapHanziHint: "Klik Hanzi untuk arti & Bookmark",
    listenSentence: "Dengar",
    pickLineHint: "Pilih kalimat atau putar video untuk mulai belajar 🎬",
    chooseSection: "Pilih Section",
    noCaptionsInSection: "Belum ada caption pada section ini.",
    toastLoginToSaveVideo: "Masuk dengan Google dulu untuk menyimpan video ya!",
    toastVideoRemoved: "Video dihapus dari Bookmark",
    toastVideoSaved: "Video disimpan ke Bookmark! ⭐",
    toastWordRemoved: "dihapus dari Bookmark",
    toastWordSaved: "disimpan ke Bookmark! 🎉",

    // Word Detail Modal
    meaningLabel: "Arti",
    noMeaningYet: "(Belum ada terjemahan)",
    charBreakdown: "Bedah Karakter",
    charsUnit: "huruf",
    contextInVideo: "Konteks Kalimat di Video",
    savedInBookmarks: "Tersimpan di Bookmark",
    saveToBookmarks: "Simpan ke Bookmark",
    signInToBookmark: "Masuk untuk Simpan Bookmark",
    listenPronunciation: "Dengarkan pelafalan",

    // Bookmarks Page
    bookmarksTitle: "Bookmark Saya ⭐",
    bookmarksSubtitle:
      "Kosakata tersimpan lengkap dengan konteks kalimat video — siap jadi bahan Flashcard!",
    flashcardSoon: "Flashcard (Segera)",
    tabHanziWords: "Kosakata Hanzi",
    tabSavedVideos: "Video Tersimpan",
    allCount: "Semua",
    emptyWordsTitle: "Belum ada kosakata tersimpan",
    emptyWordsDesc: "Klik kata Hanzi saat menonton video untuk menyimpannya ke sini.",
    startWatching: "Mulai Nonton Video",
    emptySavedVideosTitle: "Belum ada video tersimpan",
    emptySavedVideosDesc: 'Klik tombol "Simpan Video" di halaman belajar untuk menambahkannya ke sini.',
    continueLearning: "Lanjut Belajar →",
    sourceVideo: "Video sumber",
    bookmarksGuestTitle: "Simpan Kosakata & Video Favoritmu ⭐",
    bookmarksGuestDesc:
      "Masuk dengan Google dulu untuk melihat daftar Hanzi yang kamu simpan beserta kalimat konteksnya.",
    signInWithGoogle: "Masuk dengan Google",

    // Login Page
    loginBadge: "Selamat Datang di Daily Mandarin!",
    loginTitle: "Masuk untuk Simpan Progresmu",
    loginSubtitle:
      "Simpan kosakata Hanzi favorit lengkap dengan kalimat konteksnya dari drama — cukup 1 klik pakai akun Google.",
    continueWithGoogle: "Lanjutkan dengan Google",
    connectingGoogle: "Menghubungkan ke Google...",
    guestPrompt: "Mau langsung coba belajar dulu?",
    continueAsGuest: "Lanjut sebagai Guest →",

    // Admin Page
    adminOnlyTitle: "Akses Khusus Admin",
    adminPromotePrefix: "Akun",
    adminPromoteSuffix:
      "saat ini berstatus user biasa. Untuk menjadikan akun ini Admin, jalankan query berikut di database kamu:",
    adminSignInPrompt:
      "Silakan masuk dengan akun Google Admin untuk mengelola video dan caption.",
    adminTitle: "Panel Admin 🎬",
    adminSubtitle: "Kelola video drama, pembagian section, import SRT, dan klasifikasi HSK.",
    addNewVideo: "Tambah Video Baru",
    noVideosAdmin: "Belum ada video",
    noVideosAdminDesc:
      "Mulai tambahkan video YouTube atau upload file MP4 beserta subtitle SRT-nya.",
    addFirstVideo: "Tambah Video Pertama",
    edit: "Edit",
    published: "Published",
    draft: "Draft",
  },
} as const;

export type TranslationDict = (typeof TRANSLATIONS)["en"];

export function getTranslations(lang: DisplayLang) {
  return TRANSLATIONS[lang];
}
