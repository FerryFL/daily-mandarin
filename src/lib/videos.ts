import { dbQuery } from "@/lib/db";
import type {
  MandarinCaption,
  MandarinSection,
  MandarinVideo,
} from "@/types/mandarin";

export const VIDEOS_CACHE_TAG = "mandarin-videos";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VideoDetailBundle {
  video: MandarinVideo;
  sections: MandarinSection[];
  captions: MandarinCaption[];
}

const naturalTitleCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function normalizeTitleForSort(title: string): string {
  return title
    .trim()
    .replace(/\b(ep|eps|episode|part|pt|ch|vol)\.?\s*(\d)/gi, "$1 $2")
    .replace(/([.#:-])\s*(\d)/g, "$1 $2")
    .replace(/\s+/g, " ");
}

export function compareVideoTitles(a: string, b: string): number {
  const normCmp = naturalTitleCollator.compare(
    normalizeTitleForSort(a),
    normalizeTitleForSort(b)
  );
  if (normCmp !== 0) return normCmp;
  return naturalTitleCollator.compare(a, b);
}

export async function getPublishedVideosCached(): Promise<MandarinVideo[]> {
  const rows = await dbQuery<MandarinVideo>(
    `select * from public.mandarin_videos
     where is_published = true
     order by lower(title) asc, created_at asc`
  );
  return rows
    .map((v) => ({
      ...v,
      series: v.series?.trim() || null,
      hsk_level: Number(v.hsk_level) as MandarinVideo["hsk_level"],
      hsk_level_max:
        v.hsk_level_max != null
          ? (Number(v.hsk_level_max) as MandarinVideo["hsk_level"])
          : null,
      clip_start_seconds:
        v.clip_start_seconds != null ? Number(v.clip_start_seconds) : 0,
      clip_end_seconds:
        v.clip_end_seconds != null ? Number(v.clip_end_seconds) : null,
      is_demo: Boolean(v.is_demo),
    }))
    .sort((a, b) => compareVideoTitles(a.title, b.title));
}

export async function getDemoVideoId(): Promise<string | null> {
  const rows = await dbQuery<{ id: string }>(
    `select id from public.mandarin_videos
     where is_published = true
     order by is_demo desc, created_at desc
     limit 1`
  );
  return rows[0]?.id ?? null;
}

export async function getDefaultHomeSeries(): Promise<string | null> {
  const { defaultSeries } = await getDefaultHomeFilters();
  return defaultSeries;
}

export async function getDefaultHomeFilters(): Promise<{
  defaultCategory: string | null;
  defaultSeries: string | null;
}> {
  try {
    const rows = await dbQuery<{ key: string; value: string | null }>(
      `select key, value from public.mandarin_app_settings
       where key in ('default_home_series', 'default_home_category')`
    );
    const map = new Map(rows.map((r) => [r.key, r.value?.trim() || null]));
    return {
      defaultCategory: map.get("default_home_category") ?? null,
      defaultSeries: map.get("default_home_series") ?? null,
    };
  } catch {
    return { defaultCategory: null, defaultSeries: null };
  }
}

async function fetchVideoDetailSingleQuery(
  idOrSlug: string
): Promise<VideoDetailBundle | null> {
  const isUuid = UUID_REGEX.test(idOrSlug);
  const rows = await dbQuery<{
    video: MandarinVideo;
    sections: MandarinSection[];
    captions: MandarinCaption[];
  }>(
    `with target_video as (
       select * from public.mandarin_videos
       where ${isUuid ? "id = $1::uuid" : "slug = $1"}
       limit 1
     )
     select
       row_to_json(v.*) as video,
       coalesce(
         (select json_agg(s.* order by s.section_order asc)
          from public.mandarin_sections s
          where s.video_id = v.id),
         '[]'::json
       ) as sections,
       coalesce(
         (select json_agg(c.* order by c.line_order asc)
          from public.mandarin_captions c
          where c.video_id = v.id),
         '[]'::json
       ) as captions
     from target_video v`,
    [idOrSlug]
  );

  if (!rows[0]?.video) return null;

  const rawVideo = rows[0].video;
  const video: MandarinVideo = {
    ...rawVideo,
    series: rawVideo.series?.trim() || null,
    hsk_level: Number(rawVideo.hsk_level) as MandarinVideo["hsk_level"],
    hsk_level_max:
      rawVideo.hsk_level_max != null
        ? (Number(rawVideo.hsk_level_max) as MandarinVideo["hsk_level"])
        : null,
    clip_start_seconds:
      rawVideo.clip_start_seconds != null
        ? Number(rawVideo.clip_start_seconds)
        : 0,
    clip_end_seconds:
      rawVideo.clip_end_seconds != null
        ? Number(rawVideo.clip_end_seconds)
        : null,
    is_demo: Boolean(rawVideo.is_demo),
  };

  const sections: MandarinSection[] = (rows[0].sections ?? []).map((s) => ({
    ...s,
    start_time: Number(s.start_time),
    end_time: Number(s.end_time),
  }));

  const captions: MandarinCaption[] = (rows[0].captions ?? []).map((c) => ({
    ...c,
    start_time: Number(c.start_time),
    end_time: Number(c.end_time),
    tokens: Array.isArray(c.tokens) ? c.tokens : [],
  }));

  return { video, sections, captions };
}

export function getVideoDetailCached(
  idOrSlug: string
): Promise<VideoDetailBundle | null> {
  return fetchVideoDetailSingleQuery(idOrSlug);
}
