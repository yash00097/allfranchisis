import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollectionFavoriteButton } from "@/features/library/components/collection-favorite-button";
import { CollectionMediaBrowser } from "@/features/collections/components/collection-media-browser";
import { CollectionShareButton } from "@/features/collections/components/collection-share-button";
import { CollectionWatchlistButton } from "@/features/library/components/collection-watchlist-button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCollectionBySlug } from "@/features/collections";
import { getCollectionFavorite } from "@/features/library/favorites/queries";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { resolveImage, tmdbSrcSet } from "@/lib/tmdb";
import { WatchPanel } from "@/features/library/watch/components/watch-panel";
import { WatchProvider } from "@/features/library/watch/components/watch-provider";
import { getCollectionWatch } from "@/features/library/watch/queries";
import { buildEntries } from "@/features/library/watch/rules";
import { getCollectionWatchlisted } from "@/features/library/watchlist/queries";

export const dynamic = "force-dynamic";

type CollectionPageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const collection = await getCollectionBySlug((await params).slug);
  if (!collection) return {};

  const description = collection.description.trim() || SITE_DESCRIPTION;
  // Poster first: WhatsApp drops preview images over ~600 KB, and TMDB w500
  // posters are ~60 KB while backdrops may be large external files.
  const poster = resolveImage(collection.coverImageUrl, "w500");
  const image = poster ?? resolveImage(collection.backdropUrl, "w1280");
  const images = image ? [image] : undefined;

  return {
    title: `${collection.name} · ${SITE_NAME}`,
    description,
    openGraph: { title: collection.name, description, type: "website", images },
    twitter: {
      card: !poster && image ? "summary_large_image" : "summary",
      title: collection.name,
      description,
      images,
    },
  };
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const [collection, user] = await Promise.all([
    getCollectionBySlug(slug),
    getCurrentUser(),
  ]);
  if (!collection) notFound();

  const entries = buildEntries(collection.media);
  const [isFavorite, isWatchlisted, watch] = user
    ? await Promise.all([
        getCollectionFavorite({ userId: user.id, collectionId: collection.id }),
        getCollectionWatchlisted({
          userId: user.id,
          collectionId: collection.id,
        }),
        getCollectionWatch({
          userId: user.id,
          collection: { id: collection.id, slug: collection.slug, entries },
        }),
      ])
    : [false, false, null];

  const media = entries.map((entry) => ({
    ...entry.source.mediaItem,
    key: entry.key,
    displayOrder: entry.displayOrder,
    seasonLabel: entry.seasonLabel,
    isRecommended: entry.isRecommended,
  }));
  const movies = media.filter((item) => item.mediaType === "MOVIE").length;
  const shows = media.filter((item) => item.mediaType === "TV").length;
  const plural = (count: number, word: string) =>
    `${count} ${count === 1 ? word : `${word}s`}`;
  const meta = [
    plural(media.length, "title"),
    movies ? plural(movies, "movie") : null,
    shows ? plural(shows, "show") : null,
  ].filter(Boolean);
  const backdrop = resolveImage(collection.backdropUrl, "w1280");
  const cover = resolveImage(collection.coverImageUrl, "w780");

  return (
    <main className="flex flex-1 flex-col">
      <section className="relative isolate overflow-hidden border-b border-foreground/10">
        {backdrop ? (
          <img
            src={backdrop}
            srcSet={tmdbSrcSet(collection.backdropUrl, [780, 1280])}
            sizes="100vw"
            fetchPriority="high"
            alt=""
            className="absolute inset-0 -z-20 h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-background/85" />
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-10 lg:flex-row lg:items-end lg:py-16">
          {cover ? (
            <img
              src={cover}
              fetchPriority="high"
              alt={`${collection.name} cover`}
              className="aspect-2/3 w-40 object-contain ring-1 ring-foreground/10 lg:w-48"
            />
          ) : null}
          <div className="flex min-w-0 flex-col gap-6">
            <Link
              href="/collections"
              className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> All collections
            </Link>
            <div className="flex flex-col gap-3">
              <p className="font-mono text-sm text-muted-foreground tabular-nums">
                {meta.join(" · ")}
              </p>
              <h1 className="font-heading text-4xl font-medium tracking-tight lg:text-6xl">
                {collection.name}
              </h1>
              {collection.genres.length ? (
                <p className="text-sm text-muted-foreground">
                  {collection.genres.join(" · ")}
                </p>
              ) : null}
            </div>
            {collection.description ? (
              <p className="max-w-3xl text-muted-foreground">
                {collection.description}
              </p>
            ) : null}
            <div className="flex items-start gap-2">
              {user ? (
                <>
                  <CollectionFavoriteButton
                    slug={collection.slug}
                    name={collection.name}
                    isFavorite={isFavorite}
                  />
                  <CollectionWatchlistButton
                    slug={collection.slug}
                    name={collection.name}
                    isWatchlisted={isWatchlisted}
                  />
                </>
              ) : null}
              <CollectionShareButton name={collection.name} />
            </div>
          </div>
        </div>
      </section>
      <WatchProvider>
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-10">
          <WatchPanel view={watch} isSignedIn={!!user} />
          {media.length ? (
            <CollectionMediaBrowser
              media={media}
              collectionSlug={collection.slug}
              watch={watch?.entries}
            />
          ) : (
            <p className="border border-foreground/10 p-8 text-center text-muted-foreground">
              No titles in this collection yet
            </p>
          )}
        </div>
      </WatchProvider>
    </main>
  );
}
