import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser, requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

const ALLOWED_CATEGORIES = new Set([
  "caption",
  "translation",
  "timing",
  "other",
]);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await dbQuery(
    `select * from public.mandarin_video_feedback
     order by case when status = 'open' then 0 else 1 end asc, created_at desc
     limit 200`
  );
  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const sessionUser = await getServerSessionUser();

  let body: {
    videoId?: string | null;
    videoTitle?: string | null;
    category?: string;
    timestampNote?: string | null;
    message?: string;
    senderName?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Format request tidak valid." },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length < 3) {
    return NextResponse.json(
      { error: "Pesan feedback minimal 3 karakter." },
      { status: 400 }
    );
  }
  if (message.length > 2000) {
    return NextResponse.json(
      { error: "Pesan feedback maksimal 2000 karakter." },
      { status: 400 }
    );
  }

  const category =
    typeof body.category === "string" && ALLOWED_CATEGORIES.has(body.category)
      ? body.category
      : "caption";

  const videoId =
    typeof body.videoId === "string" && UUID_REGEX.test(body.videoId.trim())
      ? body.videoId.trim()
      : null;

  const videoTitle =
    typeof body.videoTitle === "string" && body.videoTitle.trim()
      ? body.videoTitle.trim().slice(0, 200)
      : null;

  const timestampNote =
    typeof body.timestampNote === "string" && body.timestampNote.trim()
      ? body.timestampNote.trim().slice(0, 80)
      : null;

  const userName =
    sessionUser?.name ||
    (typeof body.senderName === "string" && body.senderName.trim()
      ? body.senderName.trim().slice(0, 100)
      : null);

  try {
    const rows = await dbQuery<{ id: string }>(
      `insert into public.mandarin_video_feedback (
         user_id, user_name, user_email, video_id, video_title,
         category, timestamp_note, message
       ) values ($1, $2, $3, $4::uuid, $5, $6, $7, $8)
       returning id`,
      [
        sessionUser?.id ?? null,
        userName,
        sessionUser?.email ?? null,
        videoId,
        videoTitle,
        category,
        timestampNote,
        message,
      ]
    );
    return NextResponse.json({ ok: true, id: rows[0]?.id });
  } catch (err) {
    console.error("POST /api/feedback error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim feedback. Coba lagi." },
      { status: 500 }
    );
  }
}
