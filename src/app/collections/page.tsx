import * as Sentry from "@sentry/nextjs";
import { cn } from "cn";
import { Library } from "lucide-react";
import Link from "next/link";
import { CollectionBrowser } from "@/features/collections/components/collection-browser";
import { CollectionCatalog } from "@/features/collections/components/collection-catalog";
import { CollectionShelf } from "@/features/collections/components/collection-shelf";
import { CollectionsHero } from "@/features/collections/components/collections-hero";
import {
  CollectionsSearchProvider,
  SearchResultsOr,
} from "@/features/collections/components/collections-search";
import { ContinueWatching } from "@/features/collections/components/continue-watching";
import { GenreFilterBar } from "@/features/collections/components/genre-filter-bar";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { AmbientLight } from "@/components/ambient-light";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  getLandingData,
  listCollectionDiscovery,
  listCollections,
  listCollectionGenres,
} from "@/features/collections";
import { isCollectionGenre } from "@/features/collections/genres";
import { dedupeShelves } from "@/features/collections/home-rules";
import { getCollectionFavorites } from "@/features/library/favorites/queries";
import { WatchProvider } from "@/features/library/watch/components/watch-provider";
import {
  getCollectionStatuses,
  listWatchLibrary,
} from "@/features/library/watch/queries";
import type { WatchStatus } from "@/features/library/watch/rules";
import { resolveImage } from "@/lib/tmdb/images";

export const dynamic = "force-dynamic";

const SHELF_SIZE = 8;

// `contain-inline-size`: the scrolling rows must not set the page's minimum width.
const SURFACE_CLASS = "isolate contain-inline-size";

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { genre: rawGenre } = await searchParams;
  const activeGenre = isCollectionGenre(rawGenre) ? rawGenre : null;
  const [user, genres, allCollections, discovery, landing] = await Promise.all([
    getCurrentUser(),
    listCollectionGenres(),
    listCollections(),
    activeGenre ? null : listCollectionDiscovery(),
    activeGenre
      ? null
      : // The hero is decoration around search: render without it rather than fail the page.
        getLandingData().catch((error) => {
          Sentry.captureException(error);
          return null;
        }),
  ]);
  const collectionIds = allCollections.map((collection) => collection.id);
  const [statuses, favorites, watching] = user
    ? await Promise.all([
        getCollectionStatuses({ userId: user.id, collectionIds }),
        getCollectionFavorites({ userId: user.id, collectionIds }),
        activeGenre ? [] : listWatchLibrary(user.id, "WATCHING"),
      ])
    : [new Map<string, WatchStatus>(), new Set<string>(), []];

  // Search spans every collection, not just the genre or shelves shown.
  const searchPool = allCollections.map((collection) => ({
    ...collection,
    status: statuses.get(collection.id) ?? null,
    isFavorite: user ? favorites.has(collection.id) : undefined,
  }));

  if (!searchPool.length) {
    return (
      <main className={PAGE_MAIN_CLASS}>
        <EmptyCollections />
      </main>
    );
  }

  if (activeGenre) {
    const inGenre = searchPool.filter((collection) =>
      collection.genres.includes(activeGenre),
    );
    return (
      <main data-surface="glass" className={cn(PAGE_MAIN_CLASS, SURFACE_CLASS)}>
        <AmbientLight src={resolveImage(inGenre[0]?.coverImageUrl, "w342")} />
        <div className="flex flex-col gap-6">
          <PageHeader
            kicker="Explore"
            title="Collections"
            description="Franchises in watch order, across movies, television and animation"
          />
          <GenreFilterBar genres={genres} activeGenre={activeGenre} />
        </div>
        {inGenre.length ? (
          <CollectionBrowser collections={inGenre} searchPool={searchPool} />
        ) : (
          <EmptyCollections genre={activeGenre} />
        )}
      </main>
    );
  }

  const collectionsById = new Map(
    searchPool.map((collection) => [collection.id, collection]),
  );
  const hydrate = (rows: { id: string }[] = []) =>
    rows.flatMap(({ id }) => collectionsById.get(id) ?? []);
  const shelves = dedupeShelves(
    [
      {
        title: "Recently added & updated",
        collections: hydrate(discovery?.recentlyUpdated),
      },
      {
        title: "Most favorited",
        collections: hydrate(discovery?.mostFavorited),
      },
      { title: "Most watched", collections: hydrate(discovery?.mostWatched) },
    ],
    SHELF_SIZE,
  );
  const spotlight = landing?.featured ?? null;

  return (
    <main
      data-surface="glass"
      className={cn("flex flex-1 flex-col", SURFACE_CLASS)}
    >
      <CollectionsSearchProvider searchPool={searchPool}>
        <CollectionsHero
          stats={landing?.stats ?? null}
          spotlight={spotlight}
          summary={
            spotlight ? collectionsById.get(spotlight.id)?.order : undefined
          }
        />
        <div className={cn(PAGE_MAIN_CLASS, "gap-16 py-16")}>
          {/* Above search and every row, so Undo survives both. */}
          <WatchProvider>
            <SearchResultsOr>
              {user ? <ContinueWatching cards={watching} /> : null}
              <GenreFilterBar genres={genres} activeGenre={null} />
              {shelves.map((shelf, index) => (
                <CollectionShelf
                  key={shelf.title}
                  {...shelf}
                  eager={index === 0}
                />
              ))}
              <CollectionCatalog collections={searchPool} />
            </SearchResultsOr>
          </WatchProvider>
        </div>
      </CollectionsSearchProvider>
    </main>
  );
}

function EmptyCollections({ genre }: { genre?: string }) {
  return (
    <Empty className="min-h-80 border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Library />
        </EmptyMedia>
        <EmptyTitle>
          {genre ? `No ${genre} collections` : "No collections yet"}
        </EmptyTitle>
        <EmptyDescription>
          {genre ? (
            <>
              Nothing is tagged {genre} right now.{" "}
              <Link
                href="/collections"
                className="text-foreground underline decoration-primary underline-offset-4"
              >
                Show all collections
              </Link>
            </>
          ) : (
            "Curated collections will appear here when they are published."
          )}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
