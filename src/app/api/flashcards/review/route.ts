import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

type Rating = "again" | "hard" | "good" | "easy";

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const bookmarkId: string = body.bookmarkId;
  const rating: Rating = body.rating;

  if (!bookmarkId || !["again", "hard", "good", "easy"].includes(rating)) {
    return NextResponse.json({ error: "Parameter tidak valid" }, { status: 400 });
  }

  const existingRows = await dbQuery<{ ease_level: number; review_count: number }>(
    `select coalesce(ease_level, 0) as ease_level, coalesce(review_count, 0) as review_count
     from public.mandarin_word_bookmarks
     where id = $1 and user_id = $2`,
    [bookmarkId, user.id]
  );

  if (existingRows.length === 0) {
    return NextResponse.json({ error: "Bookmark tidak ditemukan" }, { status: 404 });
  }

  const currentEase = Number(existingRows[0].ease_level) || 0;
  let nextEase = currentEase;
  let intervalSql = "interval '10 minutes'";

  if (rating === "again") {
    nextEase = 0;
    intervalSql = "interval '10 minutes'";
  } else if (rating === "hard") {
    nextEase = Math.max(1, currentEase);
    intervalSql = "interval '1 day'";
  } else if (rating === "good") {
    nextEase = Math.min(3, currentEase + 1);
    intervalSql = currentEase >= 2 ? "interval '7 days'" : "interval '3 days'";
  } else if (rating === "easy") {
    nextEase = 3;
    intervalSql = currentEase >= 2 ? "interval '14 days'" : "interval '7 days'";
  }

  const updated = await dbQuery(
    `update public.mandarin_word_bookmarks
     set review_count = coalesce(review_count, 0) + 1,
         ease_level = $1,
         last_reviewed_at = now(),
         next_review_at = now() + ${intervalSql}
     where id = $2 and user_id = $3
     returning *`,
    [nextEase, bookmarkId, user.id]
  );

  return NextResponse.json({ data: updated[0] });
}
