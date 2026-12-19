import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser, requireAdminUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";
import { extractYoutubeId } from "@/lib/mandarin/processor";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const rows = await dbQuery(
      `select * from public.mandarin_video_requests
       order by
         case when status = 'pending' then 0 when status = 'approved' then 1 else 2 end,
         created_at desc`
    );
    return NextResponse.json({ data: rows });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memuat daftar request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getServerSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Silakan masuk dengan Google terlebih dahulu untuk request video." },
        { status: 401 }
      );
    }

    const body = await req.json();

    const youtubeUrl = String(body.youtube_url ?? "").trim();
    const title = String(body.title ?? "").trim();
    const category = String(body.category ?? "Drama").trim() || "Drama";
    const notes = String(body.notes ?? "").trim() || null;

    if (!youtubeUrl) {
      return NextResponse.json(
        { error: "Link YouTube wajib diisi." },
        { status: 400 }
      );
    }

    const youtubeId = extractYoutubeId(youtubeUrl);
    if (!youtubeId) {
      return NextResponse.json(
        { error: "Link YouTube tidak valid. Pastikan pakai link youtube.com atau youtu.be." },
        { status: 400 }
      );
    }

    const finalTitle = title || `Request YouTube (${youtubeId})`;

    const rows = await dbQuery(
      `insert into public.mandarin_video_requests (
        user_id, user_name, user_email, youtube_url, youtube_id, title, category, notes
      ) values ($1, $2, $3, $4, $5, $6, $7, $8)
      returning *`,
      [
        user?.id ?? null,
        user?.name ?? null,
        user?.email ?? null,
        youtubeUrl,
        youtubeId,
        finalTitle,
        category,
        notes,
      ]
    );

    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal mengirim request video";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
