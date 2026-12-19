import { NextRequest, NextResponse } from "next/server";
import { getServerSessionUser } from "@/lib/auth-server";
import { dbQuery } from "@/lib/db";

export async function GET() {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await dbQuery(
    `select * from public.mandarin_word_bookmarks
     where user_id = $1
     order by created_at desc`,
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
  const {
    hanzi,
    pinyin,
    meaning_id,
    meaning_en,
    hsk_level,
    chars,
    context_sentence,
    context_pinyin,
    context_meaning_id,
    context_meaning_en,
    video_id,
    video_title,
    timestamp_seconds,
  } = body;

  if (!hanzi) {
    return NextResponse.json({ error: "hanzi wajib diisi" }, { status: 400 });
  }

  const rows = await dbQuery(
    `insert into public.mandarin_word_bookmarks (
      user_id, hanzi, pinyin, meaning_id, meaning_en, hsk_level, chars,
      context_sentence, context_pinyin, context_meaning_id, context_meaning_en,
      video_id, video_title, timestamp_seconds
    ) values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13,$14)
    on conflict (user_id, hanzi) do update set
      pinyin = excluded.pinyin,
      meaning_id = excluded.meaning_id,
      meaning_en = excluded.meaning_en,
      hsk_level = excluded.hsk_level,
      chars = excluded.chars,
      context_sentence = excluded.context_sentence,
      context_pinyin = excluded.context_pinyin,
      context_meaning_id = excluded.context_meaning_id,
      context_meaning_en = excluded.context_meaning_en,
      video_id = excluded.video_id,
      video_title = excluded.video_title,
      timestamp_seconds = excluded.timestamp_seconds
    returning *`,
    [
      user.id,
      hanzi,
      pinyin || "",
      meaning_id || "-",
      meaning_en || null,
      hsk_level ?? null,
      JSON.stringify(chars ?? []),
      context_sentence || null,
      context_pinyin || null,
      context_meaning_id || null,
      context_meaning_en || null,
      video_id || null,
      video_title || null,
      timestamp_seconds ?? null,
    ]
  );

  return NextResponse.json({ data: rows[0] });
}

export async function DELETE(req: NextRequest) {
  const user = await getServerSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const hanzi = searchParams.get("hanzi");

  if (id) {
    await dbQuery(
      `delete from public.mandarin_word_bookmarks where id = $1 and user_id = $2`,
      [id, user.id]
    );
  } else if (hanzi) {
    await dbQuery(
      `delete from public.mandarin_word_bookmarks where hanzi = $1 and user_id = $2`,
      [hanzi, user.id]
    );
  } else {
    return NextResponse.json({ error: "id atau hanzi wajib diisi" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
