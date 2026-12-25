import { isDatabaseConfigured } from "@/lib/db";
import { getDefaultHomeSeries, getPublishedVideosCached } from "@/lib/videos";
import { HomeView } from "@/components/HomeView";
import type { MandarinVideo } from "@/types/mandarin";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isDatabaseConfigured();
  let videos: MandarinVideo[] = [];
  let defaultSeries: string | null = null;
  let loadError: string | null = null;

  if (configured) {
    try {
      [videos, defaultSeries] = await Promise.all([
        getPublishedVideosCached(),
        getDefaultHomeSeries(),
      ]);
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to load videos.";
    }
  }

  return (
    <HomeView
      configured={configured}
      videos={videos}
      defaultSeries={defaultSeries}
      loadError={loadError}
    />
  );
}
