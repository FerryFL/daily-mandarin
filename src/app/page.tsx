import { isDatabaseConfigured } from "@/lib/db";
import { getPublishedVideosCached } from "@/lib/videos";
import { HomeView } from "@/components/HomeView";
import type { MandarinVideo } from "@/types/mandarin";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isDatabaseConfigured();
  let videos: MandarinVideo[] = [];
  let loadError: string | null = null;

  if (configured) {
    try {
      videos = await getPublishedVideosCached();
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to load videos.";
    }
  }

  return (
    <HomeView configured={configured} videos={videos} loadError={loadError} />
  );
}
