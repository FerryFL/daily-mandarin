import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export const dynamic = "force-dynamic";

export interface ProfileUserSummary {
  id: string;
  name: string;
  image: string | null;
  current_streak: number;
  is_following: boolean;
}

export async function GET(req: NextRequest) {
  const viewer = await getServerSessionUser();
  const requestedUserId = req.nextUrl.searchParams.get("userId")?.trim() || null;
  const targetUserId = requestedUserId || viewer?.id || null;

  if (!targetUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const viewerId = viewer?.id ?? "";

    const userRows = await dbQuery<{
      id: string;
      name: string;
      email: string;
      image: string | null;
      role: string;
      createdAt: string;
      current_streak: number;
      longest_streak: number;
      gems: number;
      words_count: number;
      completed_stages: number;
      is_following: boolean;
    }>(
      `select
         u.id,
         u.name,
         u.email,
         u.image,
         u.role,
         u."createdAt",
         coalesce(g.current_streak, 0)::int as current_streak,
         coalesce(g.longest_streak, 0)::int as longest_streak,
         coalesce(g.gems, 0)::int as gems,
         (select count(*)::int from public.mandarin_word_bookmarks wb where wb.user_id = u.id) as words_count,
         (select count(*)::int from public.mandarin_fill_blank_progress fp where fp.user_id = u.id and fp.completed = true) as completed_stages,
         exists (
           select 1 from public.mandarin_user_follows vf
           where vf.follower_id = $2 and vf.following_id = u.id
         ) as is_following
       from public.mandarin_user u
       left join public.mandarin_user_gamification g on g.user_id = u.id
       where u.id = $1
       limit 1`,
      [targetUserId, viewerId]
    );

    const target = userRows[0];
    if (!target) {
      return NextResponse.json(
        { error: "Profil tidak ditemukan" },
        { status: 404 }
      );
    }

    const isMe = Boolean(viewer?.id && viewer.id === target.id);

    const [followersRows, followingRows] = await Promise.all([
      dbQuery<ProfileUserSummary>(
        `select
           u.id,
           u.name,
           u.image,
           coalesce(g.current_streak, 0)::int as current_streak,
           exists (
             select 1 from public.mandarin_user_follows vf
             where vf.follower_id = $2 and vf.following_id = u.id
           ) as is_following
         from public.mandarin_user_follows f
         join public.mandarin_user u on u.id = f.follower_id
         left join public.mandarin_user_gamification g on g.user_id = u.id
         where f.following_id = $1
         order by f.created_at desc
         limit 100`,
        [target.id, viewerId]
      ),
      dbQuery<ProfileUserSummary>(
        `select
           u.id,
           u.name,
           u.image,
           coalesce(g.current_streak, 0)::int as current_streak,
           exists (
             select 1 from public.mandarin_user_follows vf
             where vf.follower_id = $2 and vf.following_id = u.id
           ) as is_following
         from public.mandarin_user_follows f
         join public.mandarin_user u on u.id = f.following_id
         left join public.mandarin_user_gamification g on g.user_id = u.id
         where f.follower_id = $1
         order by f.created_at desc
         limit 100`,
        [target.id, viewerId]
      ),
    ]);

    return NextResponse.json({
      profile: {
        id: target.id,
        name: target.name || "Pelajar",
        email: isMe ? target.email : null,
        image: target.image,
        role: target.role,
        joinedAt: target.createdAt,
        isMe,
        isFollowing: isMe ? false : Boolean(target.is_following),
      },
      stats: {
        currentStreak: Number(target.current_streak ?? 0),
        longestStreak: Number(target.longest_streak ?? 0),
        gems: Number(target.gems ?? 0),
        wordsCount: Number(target.words_count ?? 0),
        completedStages: Number(target.completed_stages ?? 0),
      },
      counts: {
        followers: followersRows.length,
        following: followingRows.length,
      },
      followers: followersRows,
      following: followingRows,
    });
  } catch (err) {
    console.error("GET /api/profile error:", err);
    return NextResponse.json(
      { error: "Gagal memuat profil" },
      { status: 500 }
    );
  }
}
