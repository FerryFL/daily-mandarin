import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function GET() {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await dbQuery(
    `select vb.id, vb.user_id, vb.video_id, vb.created_at,
            row_to_json(v.*) as video
     from public.mandarin_video_bookmarks vb
     join public.mandarin_videos v on v.id = vb.video_id
     where vb.user_id = $1
     order by vb.created_at desc`,
    [user.id]
  );

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { video_id } = body;
  if (!video_id) {
    return NextResponse.json({ error: "video_id wajib diisi" }, { status: 400 });
  }

  const rows = await dbQuery(
    `insert into public.mandarin_video_bookmarks (user_id, video_id)
     values ($1, $2)
     on conflict (user_id, video_id) do nothing
     returning *`,
    [user.id, video_id]
  );

  return NextResponse.json({ data: rows[0] ?? { user_id: user.id, video_id } });
}

export async function DELETE(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const videoId = searchParams.get("videoId");

  if (id) {
    await dbQuery(
      `delete from public.mandarin_video_bookmarks where id = $1 and user_id = $2`,
      [id, user.id]
    );
  } else if (videoId) {
    await dbQuery(
      `delete from public.mandarin_video_bookmarks where video_id = $1 and user_id = $2`,
      [videoId, user.id]
    );
  } else {
    return NextResponse.json(
      { error: "id atau videoId wajib diisi" },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
