import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollectionFavoriteButton } from "@/features/library/components/collection-favorite-button";
import {
  CollectionMediaBrowser,
  type WatchTracking,
} from "@/features/collections/components/collection-media-browser";
import { CollectionShareButton } from "@/features/collections/components/collection-share-button";
import { CollectionStatusControl } from "@/features/library/components/collection-status-control";
import { CollectionWatchlistButton } from "@/features/library/components/collection-watchlist-button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCollectionBySlug } from "@/features/collections";
import { getCollectionFavorite } from "@/features/library/favorites/queries";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import { resolveImage, tmdbImage, tmdbSrcSet } from "@/lib/tmdb";
import { getCollectionStatus } from "@/features/library/watch-status/queries";
import { getCollectionWatchlisted } from "@/features/library/watchlist/queries";
import { Progress } from "@/components/ui/progress";
import {
  type PlanOption,
  WatchPlanDialog,
} from "@/features/library/components/watch-plan-dialog";
import { getWatchTracking } from "@/features/library/progress/queries";
import {
  buildEntries,
  formatSeasonLabel,
  summarizeProgress,
  type WatchEntry,
} from "@/features/library/progress/rules";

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
  const [viewerStatus, isFavorite, isWatchlisted] = user
    ? await Promise.all([
        getCollectionStatus({ userId: user.id, collectionId: collection.id }),
        getCollectionFavorite({ userId: user.id, collectionId: collection.id }),
        getCollectionWatchlisted({
          userId: user.id,
          collectionId: collection.id,
        }),
      ])
    : [null, false, false];

  // D11: tracking exists only while the viewer has a status for this collection.
  const tracking =
    user && viewerStatus
      ? await getWatchTracking({
          userId: user.id,
          collectionId: collection.id,
          mediaItemIds: collection.media.map(({ mediaItemId }) => mediaItemId),
        })
      : null;
  const watchScope = tracking?.scope ?? null;
  const progress = tracking
    ? summarizeProgress({ entries, ...tracking })
    : null;
  const quickCompleted = viewerStatus === "WATCHED" && !tracking?.trackProgress;
  const titles = new Map(
    collection.media.map(({ mediaItem }) => [mediaItem.id, mediaItem.title]),
  );
  const planOptions: PlanOption[] = user
    ? entries.map(({ key, mediaItemId, seasonNumbers, isRecommended }) => ({
        key,
        mediaItemId,
        seasonNumbers,
        isRecommended,
        title: titles.get(mediaItemId) ?? "",
        seasonLabel: seasonNumbers?.length
          ? formatSeasonLabel(seasonNumbers)
          : null,
      }))
    : [];

  const media = collection.media
    .flatMap(({ mediaItem, displayOrder, seasonGroups, isRecommended }) =>
      seasonGroups.length
        ? seasonGroups.map((group) => ({
            ...mediaItem,
            displayKey: `group:${group.id}`,
            displayOrder: group.displayOrder,
            isRecommended: Boolean(isRecommended),
            seasonLabel: group.seasons.length
              ? formatSeasonLabel(group.seasons.map((s) => s.seasonNumber))
              : "",
          }))
        : [
            {
              ...mediaItem,
              displayKey: `media:${mediaItem.id}`,
              displayOrder,
              isRecommended: Boolean(isRecommended),
              seasonLabel: "",
            },
          ],
    )
    .sort((left, right) => left.displayOrder - right.displayOrder);
  const displayKeyOf = ({ groupId, mediaItemId }: WatchEntry) =>
    groupId ? `group:${groupId}` : `media:${mediaItemId}`;
  const watchTracking: WatchTracking | undefined =
    progress && !quickCompleted
      ? {
          watchedKeys: entries
            .filter(({ key }) => progress.doneKeys.has(key))
            .map(displayKeyOf),
          inScopeKeys: entries
            .filter(({ key }) => progress.inScopeKeys.has(key))
            .map(displayKeyOf),
          entryRefs: Object.fromEntries(
            entries.map((entry) => [
              displayKeyOf(entry),
              {
                mediaItemId: entry.mediaItemId,
                seasonNumbers: entry.seasonNumbers,
              },
            ]),
          ),
        }
      : undefined;
  const movies = media.filter((item) => item.mediaType === "MOVIE").length;
  const shows = media.filter((item) => item.mediaType === "TV").length;
  const plural = (count: number, word: string) =>
    `${count} ${count === 1 ? word : `${word}s`}`;
  const meta = [
    plural(media.length, "title"),
    movies ? plural(movies, "movie") : null,
    shows ? plural(shows, "show") : null,
  ].filter(Boolean);
  const backdrop = collection.backdropUrl?.startsWith("http")
    ? collection.backdropUrl
    : tmdbImage(collection.backdropUrl, "w1280");
  const cover = collection.coverImageUrl?.startsWith("http")
    ? collection.coverImageUrl
    : tmdbImage(collection.coverImageUrl, "w780");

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
              {quickCompleted ? (
                <p className="max-w-xl text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">
                    All titles marked watched.
                  </span>{" "}
                  Not right? Choose In Progress and update what you've watched.
                </p>
              ) : progress ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {progress.total ? (
                    <>
                      <span className="font-mono text-sm tabular-nums">
                        {progress.done} / {progress.total}
                      </span>
                      <Progress
                        aria-label="Watch progress"
                        value={progress.done}
                        max={progress.total}
                        className="w-48"
                      />
                    </>
                  ) : (
                    <span className="text-sm text-muted-foreground">
                      No titles in your plan
                    </span>
                  )}
                  <WatchPlanDialog
                    slug={collection.slug}
                    options={planOptions}
                    scope={watchScope}
                    selectedKeys={[...progress.inScopeKeys]}
                    trigger="edit"
                  />
                </div>
              ) : null}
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
            <div className="flex flex-wrap items-start gap-3">
              <CollectionStatusControl
                slug={collection.slug}
                status={viewerStatus}
                isSignedIn={user !== null}
                options={planOptions}
                scope={watchScope}
                selectedKeys={progress ? [...progress.inScopeKeys] : []}
              />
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
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-10">
        {media.length ? (
          <CollectionMediaBrowser
            media={media}
            collectionSlug={collection.slug}
            tracking={watchTracking}
          />
        ) : (
          <p className="border border-foreground/10 p-8 text-center text-muted-foreground">
            No titles in this collection yet
          </p>
        )}
      </div>
    </main>
  );
}
