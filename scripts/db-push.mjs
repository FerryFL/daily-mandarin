import pg from "pg";

const { Client } = pg;

const SCHEMA_SQL = `
-- ============================================================================
-- 1. Better Auth Core Tables (Prefixed with mandarin_)
-- ============================================================================
create table if not exists public.mandarin_user (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  role text not null default 'user' check (role in ('user', 'admin')),
  "preferredLang" text not null default 'id' check ("preferredLang" in ('id', 'en'))
);

create table if not exists public.mandarin_session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references public.mandarin_user(id) on delete cascade
);
create index if not exists idx_mandarin_session_user on public.mandarin_session("userId");

create table if not exists public.mandarin_account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references public.mandarin_user(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists idx_mandarin_account_user on public.mandarin_account("userId");

create table if not exists public.mandarin_verification (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz default now(),
  "updatedAt" timestamptz default now()
);

-- Helper for updated_at trigger
create or replace function public.mandarin_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. Daily Mandarin App Tables (Prefixed with mandarin_)
-- ============================================================================
create table if not exists public.mandarin_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  description text,
  source_type text not null check (source_type in ('youtube', 'upload')),
  video_url text not null,
  youtube_id text,
  thumbnail_url text,
  hsk_level smallint not null check (hsk_level between 1 and 7),
  hsk_level_max smallint check (hsk_level_max between 1 and 7),
  category text not null default 'Drama',
  series text,
  duration_seconds integer,
  clip_start_seconds numeric(10, 3) not null default 0,
  clip_end_seconds numeric(10, 3),
  is_published boolean not null default true,
  is_demo boolean not null default false,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.mandarin_videos add column if not exists clip_start_seconds numeric(10, 3) not null default 0;
alter table public.mandarin_videos add column if not exists clip_end_seconds numeric(10, 3);
alter table public.mandarin_videos add column if not exists hsk_level_max smallint check (hsk_level_max between 1 and 7);
alter table public.mandarin_videos drop constraint if exists mandarin_videos_hsk_level_check;
alter table public.mandarin_videos add constraint mandarin_videos_hsk_level_check check (hsk_level between 1 and 7);
alter table public.mandarin_videos drop constraint if exists mandarin_videos_hsk_level_max_check;
alter table public.mandarin_videos add constraint mandarin_videos_hsk_level_max_check check (hsk_level_max between 1 and 7);
alter table public.mandarin_videos add column if not exists series text;
alter table public.mandarin_videos add column if not exists is_demo boolean not null default false;
create unique index if not exists idx_mandarin_videos_single_demo on public.mandarin_videos (is_demo) where is_demo = true;

-- If upgrading from previous uuid created_by column, convert safely to text
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'mandarin_videos'
      and column_name = 'created_by' and data_type = 'uuid'
  ) then
    alter table public.mandarin_videos drop constraint if exists mandarin_videos_created_by_fkey;
    alter table public.mandarin_videos alter column created_by type text using created_by::text;
  end if;
end $$;

create index if not exists idx_mandarin_videos_hsk on public.mandarin_videos(hsk_level);
create index if not exists idx_mandarin_videos_published on public.mandarin_videos(is_published, created_at desc);

drop trigger if exists trg_mandarin_videos_updated_at on public.mandarin_videos;
create trigger trg_mandarin_videos_updated_at
  before update on public.mandarin_videos
  for each row execute function public.mandarin_set_updated_at();

create table if not exists public.mandarin_sections (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.mandarin_videos(id) on delete cascade,
  section_order integer not null,
  title text not null,
  start_time numeric(10, 3) not null,
  end_time numeric(10, 3) not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_mandarin_sections_video on public.mandarin_sections(video_id, section_order);

create table if not exists public.mandarin_captions (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.mandarin_videos(id) on delete cascade,
  section_id uuid references public.mandarin_sections(id) on delete set null,
  line_order integer not null,
  start_time numeric(10, 3) not null,
  end_time numeric(10, 3) not null,
  hanzi text not null,
  pinyin text not null,
  meaning_id text not null,
  meaning_en text,
  tokens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_mandarin_captions_video on public.mandarin_captions(video_id, line_order);
create index if not exists idx_mandarin_captions_section on public.mandarin_captions(section_id);

-- If upgrading from previous uuid user_id bookmarks, recreate cleanly with text user_id for Better Auth
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'mandarin_word_bookmarks'
      and column_name = 'user_id' and data_type = 'uuid'
  ) then
    drop table public.mandarin_word_bookmarks;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'mandarin_video_bookmarks'
      and column_name = 'user_id' and data_type = 'uuid'
  ) then
    drop table public.mandarin_video_bookmarks;
  end if;
end $$;

create table if not exists public.mandarin_word_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.mandarin_user(id) on delete cascade,
  hanzi text not null,
  pinyin text not null,
  meaning_id text not null,
  meaning_en text,
  hsk_level smallint check (hsk_level between 1 and 7),
  chars jsonb not null default '[]'::jsonb,
  context_sentence text,
  context_pinyin text,
  context_meaning_id text,
  context_meaning_en text,
  video_id uuid references public.mandarin_videos(id) on delete set null,
  video_title text,
  timestamp_seconds numeric(10, 3),
  review_count integer not null default 0,
  ease_level smallint not null default 0,
  next_review_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, hanzi)
);
alter table public.mandarin_word_bookmarks add column if not exists review_count integer not null default 0;
alter table public.mandarin_word_bookmarks add column if not exists ease_level smallint not null default 0;
alter table public.mandarin_word_bookmarks add column if not exists next_review_at timestamptz not null default now();
alter table public.mandarin_word_bookmarks add column if not exists last_reviewed_at timestamptz;
alter table public.mandarin_word_bookmarks drop constraint if exists mandarin_word_bookmarks_hsk_level_check;
alter table public.mandarin_word_bookmarks add constraint mandarin_word_bookmarks_hsk_level_check check (hsk_level between 1 and 7);
create index if not exists idx_mandarin_word_bookmarks_user on public.mandarin_word_bookmarks(user_id, created_at desc);

create table if not exists public.mandarin_video_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.mandarin_user(id) on delete cascade,
  video_id uuid not null references public.mandarin_videos(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, video_id)
);
create index if not exists idx_mandarin_video_bookmarks_user on public.mandarin_video_bookmarks(user_id, created_at desc);

create table if not exists public.mandarin_video_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text references public.mandarin_user(id) on delete set null,
  user_name text,
  user_email text,
  youtube_url text not null,
  youtube_id text,
  title text not null,
  category text not null default 'Drama',
  notes text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_video_id uuid references public.mandarin_videos(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_mandarin_video_requests_status on public.mandarin_video_requests(status, created_at desc);

drop trigger if exists trg_mandarin_video_requests_updated_at on public.mandarin_video_requests;
create trigger trg_mandarin_video_requests_updated_at
  before update on public.mandarin_video_requests
  for each row execute function public.mandarin_set_updated_at();

-- ============================================================================
-- 3. Gamification Tables: Streak, Gems, Streak Freeze & Activity Logs
-- ============================================================================
create table if not exists public.mandarin_user_gamification (
  user_id text primary key references public.mandarin_user(id) on delete cascade,
  current_streak integer not null default 0,
  longest_streak integer not null default 0,
  last_activity_date date,
  gems integer not null default 0,
  streak_freezes integer not null default 0,
  timezone text not null default 'Asia/Jakarta',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_mandarin_user_gamification_updated_at on public.mandarin_user_gamification;
create trigger trg_mandarin_user_gamification_updated_at
  before update on public.mandarin_user_gamification
  for each row execute function public.mandarin_set_updated_at();

create table if not exists public.mandarin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.mandarin_user(id) on delete cascade,
  activity_date date not null,
  activity_type text not null check (activity_type in ('flashcard', 'video', 'fill_blank', 'bookmark', 'freeze')),
  gems_earned integer not null default 0,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_mandarin_activity_logs_user_date
  on public.mandarin_activity_logs(user_id, activity_date desc);

-- ============================================================================
-- 4. Fill-in-the-Blank Level Progress (Duolingo-style Practice)
-- ============================================================================
create table if not exists public.mandarin_fill_blank_progress (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.mandarin_user(id) on delete cascade,
  hsk_level smallint not null check (hsk_level between 1 and 7),
  stage_number integer not null check (stage_number >= 1),
  best_score integer not null default 0,
  total_questions integer not null default 5,
  stars smallint not null default 0 check (stars between 0 and 3),
  completed boolean not null default false,
  attempts integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, hsk_level, stage_number)
);
alter table public.mandarin_fill_blank_progress drop constraint if exists mandarin_fill_blank_progress_hsk_level_check;
alter table public.mandarin_fill_blank_progress add constraint mandarin_fill_blank_progress_hsk_level_check check (hsk_level between 1 and 7);
create index if not exists idx_mandarin_fill_blank_user_hsk
  on public.mandarin_fill_blank_progress(user_id, hsk_level, stage_number);

drop trigger if exists trg_mandarin_fill_blank_updated_at on public.mandarin_fill_blank_progress;
create trigger trg_mandarin_fill_blank_updated_at
  before update on public.mandarin_fill_blank_progress
  for each row execute function public.mandarin_set_updated_at();

-- ============================================================================
-- 5. Social Graph: Following & Followers
-- ============================================================================
create table if not exists public.mandarin_user_follows (
  follower_id text not null references public.mandarin_user(id) on delete cascade,
  following_id text not null references public.mandarin_user(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists idx_mandarin_user_follows_follower
  on public.mandarin_user_follows(follower_id, created_at desc);
create index if not exists idx_mandarin_user_follows_following
  on public.mandarin_user_follows(following_id, created_at desc);

-- ============================================================================
-- 6. Video & Caption Feedback
-- ============================================================================
create table if not exists public.mandarin_video_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id text references public.mandarin_user(id) on delete set null,
  user_name text,
  user_email text,
  video_id uuid references public.mandarin_videos(id) on delete set null,
  video_title text,
  category text not null default 'caption' check (category in ('caption', 'translation', 'timing', 'other')),
  timestamp_note text,
  message text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);
create index if not exists idx_mandarin_video_feedback_status
  on public.mandarin_video_feedback(status, created_at desc);

-- ============================================================================
-- 7. App Settings (Key-Value for Admin Config)
-- ============================================================================
create table if not exists public.mandarin_app_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
`;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL tidak ditemukan di .env");
    process.exit(1);
  }

  const client = new Client({
    connectionString: databaseUrl,
    ssl: databaseUrl.includes("localhost") ? false : { rejectUnauthorized: false },
  });

  try {
    console.log("Menghubungkan ke database...");
    await client.connect();
    console.log("Menerapkan schema Better Auth + Daily Mandarin (prefix mandarin_*)...");
    await client.query(SCHEMA_SQL);
    console.log("Sukses! Semua tabel mandarin_* siap digunakan.");
  } catch (err) {
    console.error("Gagal push schema:", err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
