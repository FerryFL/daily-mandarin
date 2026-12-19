import { dbQuery, isDatabaseConfigured } from "@/lib/db";
import { HomeView } from "@/components/HomeView";
import type { MandarinVideo } from "@/types/mandarin";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isDatabaseConfigured();
  let videos: MandarinVideo[] = [];
  let loadError: string | null = null;

  if (configured) {
    try {
      videos = await dbQuery<MandarinVideo>(
        `select * from public.mandarin_videos
         where is_published = true
         order by created_at desc`
      );
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to load videos.";
    }
  }

  return (
    <HomeView configured={configured} videos={videos} loadError={loadError} />
  );
}
