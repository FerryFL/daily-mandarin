import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const targetUserId =
      typeof body?.targetUserId === "string" ? body.targetUserId.trim() : "";

    if (!targetUserId) {
      return NextResponse.json(
        { error: "targetUserId wajib diisi" },
        { status: 400 }
      );
    }

    if (targetUserId === user.id) {
      return NextResponse.json(
        { error: "Tidak bisa mengikuti diri sendiri" },
        { status: 400 }
      );
    }

    // Verify target user exists
    const targetRows = await dbQuery<{ id: string }>(
      `select id from public.mandarin_user where id = $1 limit 1`,
      [targetUserId]
    );
    if (targetRows.length === 0) {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan" },
        { status: 404 }
      );
    }

    const existing = await dbQuery<{ follower_id: string }>(
      `select follower_id
       from public.mandarin_user_follows
       where follower_id = $1 and following_id = $2
       limit 1`,
      [user.id, targetUserId]
    );

    let following: boolean;
    if (existing.length > 0) {
      await dbQuery(
        `delete from public.mandarin_user_follows
         where follower_id = $1 and following_id = $2`,
        [user.id, targetUserId]
      );
      following = false;
    } else {
      await dbQuery(
        `insert into public.mandarin_user_follows (follower_id, following_id)
         values ($1, $2)
         on conflict do nothing`,
        [user.id, targetUserId]
      );
      following = true;
    }

    return NextResponse.json({ following });
  } catch (err) {
    console.error("POST /api/profile/follow error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status ikuti" },
      { status: 500 }
    );
  }
}
