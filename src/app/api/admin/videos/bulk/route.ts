import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdminUser } from "@/lib/auth-server";
import { getPool } from "@/lib/db";
import { extractYoutubeId, slugify } from "@/lib/mandarin/processor";
import { VIDEOS_CACHE_TAG } from "@/lib/videos";

interface BulkVideoInput {
  title?: string;
  slug?: string;
  category?: string;
  series?: string | null;
  source_type?: string;
  video_url?: string;
}

export async function POST(req: NextRequest) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: { items?: BulkVideoInput[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Format request tidak valid." },
      { status: 400 }
    );
  }

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (rawItems.length === 0) {
    return NextResponse.json(
      { error: "Minimal isi 1 video untuk ditambahkan." },
      { status: 400 }
    );
  }

  if (rawItems.length > 100) {
    return NextResponse.json(
      { error: "Maksimal 100 video dalam satu kali Add Bulk." },
      { status: 400 }
    );
  }

  const normalized: Array<{
    title: string;
    slug: string;
    category: string;
    series: string | null;
    source_type: "youtube" | "upload";
    video_url: string;
    youtube_id: string | null;
    thumbnail_url: string | null;
  }> = [];

  const seenSlugs = new Set<string>();

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i] ?? {};
    const idxLabel = `Video #${i + 1}`;

    const title = typeof item.title === "string" ? item.title.trim() : "";
    if (!title) {
      return NextResponse.json(
        { error: `${idxLabel}: Judul wajib diisi.` },
        { status: 400 }
      );
    }

    const rawSlug =
      typeof item.slug === "string" && item.slug.trim()
        ? slugify(item.slug.trim())
        : slugify(title);
    if (!rawSlug) {
      return NextResponse.json(
        { error: `${idxLabel}: Slug tidak valid.` },
        { status: 400 }
      );
    }
    if (seenSlugs.has(rawSlug)) {
      return NextResponse.json(
        { error: `${idxLabel}: Slug "${rawSlug}" duplikat di daftar ini.` },
        { status: 400 }
      );
    }
    seenSlugs.add(rawSlug);

    const sourceType: "youtube" | "upload" =
      item.source_type === "upload" ? "upload" : "youtube";
    const videoUrl =
      typeof item.video_url === "string" ? item.video_url.trim() : "";
    if (!videoUrl) {
      return NextResponse.json(
        { error: `${idxLabel}: URL sumber video wajib diisi.` },
        { status: 400 }
      );
    }

    let youtubeId: string | null = null;
    let thumbnailUrl: string | null = null;
    if (sourceType === "youtube") {
      youtubeId = extractYoutubeId(videoUrl);
      if (!youtubeId) {
        return NextResponse.json(
          { error: `${idxLabel}: Link YouTube tidak valid.` },
          { status: 400 }
        );
      }
      thumbnailUrl = `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
    }

    const category =
      typeof item.category === "string" && item.category.trim()
        ? item.category.trim()
        : "Drama";
    const series =
      typeof item.series === "string" && item.series.trim()
        ? item.series.trim()
        : null;

    normalized.push({
      title,
      slug: rawSlug,
      category,
      series,
      source_type: sourceType,
      video_url: videoUrl,
      youtube_id: youtubeId,
      thumbnail_url: thumbnailUrl,
    });
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    const insertedIds: string[] = [];
    for (const v of normalized) {
      const res = await client.query(
        `insert into public.mandarin_videos (
           title, slug, source_type, video_url, youtube_id,
           thumbnail_url, hsk_level, category, series,
           is_published, created_by
         ) values ($1,$2,$3,$4,$5,$6,1,$7,$8,false,$9)
         returning id`,
        [
          v.title,
          v.slug,
          v.source_type,
          v.video_url,
          v.youtube_id,
          v.thumbnail_url,
          v.category,
          v.series,
          admin.id,
        ]
      );
      insertedIds.push(res.rows[0].id);
    }

    await client.query("COMMIT");
    revalidateTag(VIDEOS_CACHE_TAG);
    revalidatePath("/");

    return NextResponse.json({
      ok: true,
      count: insertedIds.length,
      ids: insertedIds,
    });
  } catch (err: unknown) {
    await client.query("ROLLBACK");
    const pgErr = err as { code?: string; detail?: string; message?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json(
        {
          error: `Ada slug yang sudah dipakai di database. ${pgErr.detail || ""}`.trim(),
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: pgErr?.message || "Gagal menyimpan video bulk." },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
