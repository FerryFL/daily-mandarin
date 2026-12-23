import { unstable_cache } from "next/cache";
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

export const getPublishedVideosCached = unstable_cache(
  async (): Promise<MandarinVideo[]> => {
    const rows = await dbQuery<MandarinVideo>(
      `select * from public.mandarin_videos
       where is_published = true
       order by created_at desc`
    );
    return rows.map((v) => ({
      ...v,
      clip_start_seconds:
        v.clip_start_seconds != null ? Number(v.clip_start_seconds) : 0,
      clip_end_seconds:
        v.clip_end_seconds != null ? Number(v.clip_end_seconds) : null,
    }));
  },
  ["published-videos-list"],
  {
    revalidate: 60,
    tags: [VIDEOS_CACHE_TAG],
  }
);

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
    clip_start_seconds:
      rawVideo.clip_start_seconds != null
        ? Number(rawVideo.clip_start_seconds)
        : 0,
    clip_end_seconds:
      rawVideo.clip_end_seconds != null
        ? Number(rawVideo.clip_end_seconds)
        : null,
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
  const cachedFn = unstable_cache(
    () => fetchVideoDetailSingleQuery(idOrSlug),
    ["video-detail", idOrSlug],
    {
      revalidate: 120,
      tags: [VIDEOS_CACHE_TAG, `video-${idOrSlug}`],
    }
  );
  return cachedFn();
}
