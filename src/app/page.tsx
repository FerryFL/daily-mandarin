import { isDatabaseConfigured } from "@/lib/db";
import { getDefaultHomeFilters, getPublishedVideosCached } from "@/lib/videos";
import { HomeView } from "@/components/HomeView";
import type { MandarinVideo } from "@/types/mandarin";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const configured = isDatabaseConfigured();
  let videos: MandarinVideo[] = [];
  let defaultCategory: string | null = null;
  let defaultSeries: string | null = null;
  let loadError: string | null = null;

  if (configured) {
    try {
      const [loadedVideos, homeFilters] = await Promise.all([
        getPublishedVideosCached(),
        getDefaultHomeFilters(),
      ]);
      videos = loadedVideos;
      defaultCategory = homeFilters.defaultCategory;
      defaultSeries = homeFilters.defaultSeries;
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to load videos.";
    }
  }

  return (
    <HomeView
      configured={configured}
      videos={videos}
      defaultCategory={defaultCategory}
      defaultSeries={defaultSeries}
      loadError={loadError}
    />
  );
}
