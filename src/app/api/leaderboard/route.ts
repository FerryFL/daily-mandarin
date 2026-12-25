import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";
import {
  addDays,
  DEFAULT_TIMEZONE,
  getLocalDateString,
} from "@/lib/gamification";

export const dynamic = "force-dynamic";

export type LeaderboardMetric = "gems" | "streak";
export type LeaderboardPeriod = "weekly" | "all_time";
export type LeaderboardScope = "global" | "following";

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  image: string | null;
  role: string;
  score: number;
  weekly_gems: number;
  all_time_gems: number;
  current_streak: number;
  longest_streak: number;
  is_me: boolean;
  is_following: boolean;
}

interface LeaderboardRow {
  rank: number;
  id: string;
  name: string;
  image: string | null;
  role: string;
  score: number;
  weekly_gems: number;
  all_time_gems: number;
  current_streak: number;
  longest_streak: number;
  is_following: boolean;
  total_participants: number;
}

function getCurrentWeekRange(todayYmd: string): {
  weekStart: string;
  weekEnd: string;
} {
  const [y, m, d] = todayYmd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const weekStart = addDays(todayYmd, diffToMonday);
  const weekEnd = addDays(weekStart, 6);
  return { weekStart, weekEnd };
}

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;

  const rawMetric = searchParams.get("metric");
  const metric: LeaderboardMetric =
    rawMetric === "streak" ? "streak" : "gems";

  const rawPeriod = searchParams.get("period");
  const period: LeaderboardPeriod =
    rawPeriod === "all_time" ? "all_time" : "weekly";

  const rawScope = searchParams.get("scope");
  const scope: LeaderboardScope =
    rawScope === "following" ? "following" : "global";

  const rawLimit = Number(searchParams.get("limit") || 50);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
    : 50;

  const viewer = await getServerSessionUser();
  const viewerId = viewer?.id ?? "";

  const today = getLocalDateString(new Date(), DEFAULT_TIMEZONE);
  const { weekStart, weekEnd } = getCurrentWeekRange(today);

  if (scope === "following" && !viewerId) {
    return NextResponse.json({
      metric,
      period,
      scope,
      weekStart,
      weekEnd,
      today,
      timezone: DEFAULT_TIMEZONE,
      requiresAuth: true,
      totalParticipants: 0,
      followingCount: 0,
      entries: [],
      currentUser: null,
    });
  }

  try {
    const rows = await dbQuery<LeaderboardRow>(
      `with base as (
         select
           u.id,
           coalesce(nullif(trim(u.name), ''), 'Pelajar') as name,
           u.image,
           u.role,
           u."createdAt" as created_at,
           case
             when g.last_activity_date is null or coalesce(g.current_streak, 0) <= 0 then 0
             when ($1::date - g.last_activity_date) <= 1 then g.current_streak
             when (coalesce(g.streak_freezes, 0) + (coalesce(g.gems, 0) / 120)) >= (($1::date - g.last_activity_date) - 1) then g.current_streak
             else 0
           end::int as current_streak,
           coalesce(g.longest_streak, 0)::int as longest_streak,
           coalesce(w.weekly_gems, 0)::int as weekly_gems,
           greatest(coalesce(a.all_time_gems, 0), coalesce(g.gems, 0))::int as all_time_gems,
           exists (
             select 1
             from public.mandarin_user_follows vf
             where vf.follower_id = $2 and vf.following_id = u.id
           ) as is_following
         from public.mandarin_user u
         left join public.mandarin_user_gamification g on g.user_id = u.id
         left join (
           select user_id, sum(gems_earned)::int as weekly_gems
           from public.mandarin_activity_logs
           where activity_date >= $3::date and activity_type <> 'freeze'
           group by user_id
         ) w on w.user_id = u.id
         left join (
           select user_id, sum(gems_earned)::int as all_time_gems
           from public.mandarin_activity_logs
           where activity_type <> 'freeze'
           group by user_id
         ) a on a.user_id = u.id
         where (
           $4::text = 'global'
           or u.id = $2
           or exists (
             select 1
             from public.mandarin_user_follows f
             where f.follower_id = $2 and f.following_id = u.id
           )
         )
       ),
       ranked as (
         select
           *,
           case
             when $5::text = 'streak' then current_streak
             when $6::text = 'all_time' then all_time_gems
             else weekly_gems
           end as score,
           row_number() over (
             order by
               case
                 when $5::text = 'streak' then current_streak
                 when $6::text = 'all_time' then all_time_gems
                 else weekly_gems
               end desc,
               case
                 when $5::text = 'streak' then longest_streak
                 else current_streak
               end desc,
               all_time_gems desc,
               created_at asc,
               id asc
           )::int as rank
         from base
       )
       select
         rank,
         id,
         name,
         image,
         role,
         score,
         weekly_gems,
         all_time_gems,
         current_streak,
         longest_streak,
         is_following,
         (select count(*)::int from ranked) as total_participants
       from ranked
       where rank <= $7 or id = $2
       order by rank asc`,
      [today, viewerId, weekStart, scope, metric, period, limit]
    );

    const mapRow = (r: LeaderboardRow): LeaderboardEntry => ({
      rank: Number(r.rank),
      id: r.id,
      name: r.name,
      image: r.image,
      role: r.role,
      score: Number(r.score ?? 0),
      weekly_gems: Number(r.weekly_gems ?? 0),
      all_time_gems: Number(r.all_time_gems ?? 0),
      current_streak: Number(r.current_streak ?? 0),
      longest_streak: Number(r.longest_streak ?? 0),
      is_me: Boolean(viewerId && r.id === viewerId),
      is_following: Boolean(r.is_following),
    });

    const entries = rows.filter((r) => Number(r.rank) <= limit).map(mapRow);
    const currentUserRow = viewerId
      ? rows.find((r) => r.id === viewerId) ?? null
      : null;
    const currentUser = currentUserRow ? mapRow(currentUserRow) : null;
    const totalParticipants = Number(rows[0]?.total_participants ?? 0);

    let followingCount = 0;
    if (viewerId && scope === "following") {
      followingCount = Math.max(0, totalParticipants - (currentUser ? 1 : 0));
    }

    return NextResponse.json({
      metric,
      period,
      scope,
      weekStart,
      weekEnd,
      today,
      timezone: DEFAULT_TIMEZONE,
      requiresAuth: false,
      totalParticipants,
      followingCount,
      entries,
      currentUser,
    });
  } catch (err) {
    console.error("GET /api/leaderboard error:", err);
    return NextResponse.json(
      { error: "Gagal memuat papan peringkat" },
      { status: 500 }
    );
  }
}
