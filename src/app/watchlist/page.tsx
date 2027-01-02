import { auth } from "@clerk/nextjs/server";
import { AmbientSource } from "@/components/ambient-light";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { CollectionBrowser } from "@/features/collections/components/collection-browser";
import { getCurrentUser } from "@/lib/auth/current-user";
import { withWatchStatuses } from "@/features/library/watch/queries";
import { listUserWatchlistCollections } from "@/features/library/watchlist/queries";
import { resolveImage } from "@/lib/tmdb/images";

export const dynamic = "force-dynamic";

export default async function WatchlistPage() {
  await auth.protect();
  const user = await getCurrentUser();
  const collections = user
    ? await withWatchStatuses(
        user.id,
        await listUserWatchlistCollections({ userId: user.id }),
      )
    : [];

  return (
    <main className={PAGE_MAIN_CLASS}>
      <AmbientSource
        src={resolveImage(collections[0]?.coverImageUrl, "w342")}
      />
      <PageHeader
        kicker="Your library"
        title="Watchlist"
        description="Collections you want to watch later"
      />
      <CollectionBrowser
        collections={collections}
        emptyTitle="Your watchlist is empty"
        emptyDescription="Click the bookmark on a collection to add it to your watchlist."
      />
    </main>
  );
}
