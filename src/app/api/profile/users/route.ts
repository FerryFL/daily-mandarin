import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";

  try {
    const rows = await dbQuery<{
      id: string;
      name: string;
      image: string | null;
      current_streak: number;
      is_following: boolean;
    }>(
      `select
         u.id,
         u.name,
         u.image,
         coalesce(g.current_streak, 0)::int as current_streak,
         exists (
           select 1 from public.mandarin_user_follows f
           where f.follower_id = $1 and f.following_id = u.id
         ) as is_following
       from public.mandarin_user u
       left join public.mandarin_user_gamification g on g.user_id = u.id
       where u.id <> $1
         and ($2 = '' or lower(u.name) like '%' || lower($2) || '%')
       order by coalesce(g.current_streak, 0) desc, u."createdAt" desc
       limit 25`,
      [user.id, q]
    );

    return NextResponse.json({ users: rows });
  } catch (err) {
    console.error("GET /api/profile/users error:", err);
    return NextResponse.json(
      { error: "Gagal mencari pengguna" },
      { status: 500 }
    );
  }
}
