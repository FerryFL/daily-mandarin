import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export const dynamic = "force-dynamic";

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  created_at: string;
  providers: string[];
  last_login_at: string | null;
  last_active_at: string | null;
  active_sessions: number;
  total_sessions: number;
  current_streak: number;
  gems: number;
  last_activity_date: string | null;
  words_count: number;
}

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const rows = await dbQuery<{
      id: string;
      name: string;
      email: string;
      image: string | null;
      role: string;
      created_at: string;
      providers: string[] | null;
      last_login_at: string | null;
      last_active_at: string | null;
      active_sessions: number;
      total_sessions: number;
      current_streak: number;
      gems: number;
      last_activity_date: string | null;
      words_count: number;
    }>(
      `select
         u.id,
         coalesce(nullif(trim(u.name), ''), 'Pelajar') as name,
         u.email,
         u.image,
         u.role,
         u."createdAt" as created_at,
         coalesce(acc.providers, array[]::text[]) as providers,
         nullif(
           greatest(
             coalesce(sess.last_login_at, '-infinity'::timestamptz),
             coalesce(acc.last_oauth_at, '-infinity'::timestamptz),
             coalesce(u."createdAt", '-infinity'::timestamptz)
           ),
           '-infinity'::timestamptz
         ) as last_login_at,
         nullif(
           greatest(
             coalesce(sess.last_active_at, '-infinity'::timestamptz),
             coalesce(act.last_activity_at, '-infinity'::timestamptz),
             coalesce(acc.last_oauth_at, '-infinity'::timestamptz),
             coalesce(g.updated_at, '-infinity'::timestamptz),
             coalesce(u."createdAt", '-infinity'::timestamptz)
           ),
           '-infinity'::timestamptz
         ) as last_active_at,
         coalesce(sess.active_sessions, 0)::int as active_sessions,
         coalesce(sess.total_sessions, 0)::int as total_sessions,
         coalesce(g.current_streak, 0)::int as current_streak,
         coalesce(g.gems, 0)::int as gems,
         g.last_activity_date::text as last_activity_date,
         coalesce(wb.words_count, 0)::int as words_count
       from public.mandarin_user u
       left join (
         select
           "userId",
           array_agg(distinct "providerId") as providers,
           max(greatest("createdAt", "updatedAt")) as last_oauth_at
         from public.mandarin_account
         group by "userId"
       ) acc on acc."userId" = u.id
       left join (
         select
           "userId",
           max("createdAt") as last_login_at,
           max(greatest("createdAt", "updatedAt")) as last_active_at,
           count(*) filter (where "expiresAt" > now())::int as active_sessions,
           count(*)::int as total_sessions
         from public.mandarin_session
         group by "userId"
       ) sess on sess."userId" = u.id
       left join (
         select
           user_id,
           max(created_at) as last_activity_at
         from public.mandarin_activity_logs
         group by user_id
       ) act on act.user_id = u.id
       left join public.mandarin_user_gamification g on g.user_id = u.id
       left join (
         select user_id, count(*)::int as words_count
         from public.mandarin_word_bookmarks
         group by user_id
       ) wb on wb.user_id = u.id
       order by
         greatest(
           coalesce(sess.last_active_at, '-infinity'::timestamptz),
           coalesce(act.last_activity_at, '-infinity'::timestamptz),
           coalesce(acc.last_oauth_at, '-infinity'::timestamptz),
           coalesce(g.updated_at, '-infinity'::timestamptz),
           coalesce(u."createdAt", '-infinity'::timestamptz)
         ) desc,
         u."createdAt" desc`
    );

    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const sevenDaysMs = 7 * oneDayMs;

    const users: AdminUserRecord[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      image: r.image,
      role: r.role,
      created_at: r.created_at,
      providers: Array.isArray(r.providers) ? r.providers : [],
      last_login_at: r.last_login_at,
      last_active_at: r.last_active_at,
      active_sessions: Number(r.active_sessions ?? 0),
      total_sessions: Number(r.total_sessions ?? 0),
      current_streak: Number(r.current_streak ?? 0),
      gems: Number(r.gems ?? 0),
      last_activity_date: r.last_activity_date,
      words_count: Number(r.words_count ?? 0),
    }));

    const googleUsers = users.filter((u) =>
      u.providers.includes("google")
    ).length;
    const active24h = users.filter((u) => {
      const ts = u.last_active_at || u.last_login_at;
      return ts ? now - new Date(ts).getTime() <= oneDayMs : false;
    }).length;
    const active7d = users.filter((u) => {
      const ts = u.last_active_at || u.last_login_at;
      return ts ? now - new Date(ts).getTime() <= sevenDaysMs : false;
    }).length;

    return NextResponse.json({
      users,
      summary: {
        totalUsers: users.length,
        googleUsers,
        active24h,
        active7d,
      },
    });
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar pengguna." },
      { status: 500 }
    );
  }
}
