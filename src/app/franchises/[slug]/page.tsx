import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CollectionBrowser } from "@/features/collections/components/collection-browser";
import { Badge } from "@/components/ui/badge";
import { AmbientSource } from "@/components/ambient-light";
import { HeroArtwork } from "@/components/hero-artwork";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCollectionFavorites } from "@/features/library/favorites/queries";
import { getFranchiseBySlug } from "@/features/franchises/queries";
import { resolveImage, tmdbSrcSet } from "@/lib/tmdb/images";
import { getCollectionStatuses } from "@/features/library/watch/queries";
import type { WatchStatus } from "@/features/library/watch/rules";

export const dynamic = "force-dynamic";

type FranchisePageProps = {
  params: Promise<{ slug: string }>;
};

export default async function FranchisePage({ params }: FranchisePageProps) {
  const { slug } = await params;
  const [franchise, user] = await Promise.all([
    getFranchiseBySlug(slug),
    getCurrentUser(),
  ]);
  if (!franchise) notFound();

  const collections = franchise.collections.map(({ collection }) => collection);
  const collectionIds = collections.map((collection) => collection.id);
  const [statuses, favorites] = user
    ? await Promise.all([
        getCollectionStatuses({ userId: user.id, collectionIds }),
        getCollectionFavorites({ userId: user.id, collectionIds }),
      ])
    : [new Map<string, WatchStatus>(), new Set<string>()];
  const collectionsWithStatus = collections.map((collection) => ({
    ...collection,
    status: statuses.get(collection.id) ?? null,
    isFavorite: user ? favorites.has(collection.id) : undefined,
  }));
  const backdrop = resolveImage(franchise.backdropUrl, "w1280");
  const cover = resolveImage(franchise.coverImageUrl, "w780");
  const count = collections.length;

  return (
    <main className="flex flex-1 flex-col">
      <AmbientSource
        src={
          resolveImage(franchise.backdropUrl, "w300") ??
          resolveImage(franchise.coverImageUrl, "w342")
        }
      />
      <section className="relative isolate">
        <HeroArtwork
          src={backdrop}
          srcSet={tmdbSrcSet(franchise.backdropUrl, [780, 1280])}
          scrim="full"
        />
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-16 lg:flex-row lg:items-end">
          {cover ? (
            <img
              src={cover}
              fetchPriority="high"
              alt={`${franchise.name} cover`}
              className="aspect-2/3 w-40 object-contain ring-1 ring-foreground/10 lg:w-48"
            />
          ) : null}
          <div className="flex min-w-0 flex-col gap-6">
            <Link
              href="/franchises"
              className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="size-4" /> All franchises
            </Link>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">Beta</Badge>
              <Badge variant="outline">
                {count} {count === 1 ? "collection" : "collections"}
              </Badge>
            </div>
            <h1 className="font-heading text-4xl font-medium tracking-tight wrap-anywhere sm:text-6xl">
              {franchise.name}
            </h1>
            <p className="max-w-3xl text-muted-foreground">
              {franchise.description}
            </p>
          </div>
        </div>
      </section>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 pb-16">
        {count ? (
          <CollectionBrowser
            collections={collectionsWithStatus}
            emptyTitle="No collections in this franchise"
            emptyDescription="Try a different collection name."
          />
        ) : (
          <p className="glass-tile p-8 text-center text-muted-foreground">
            This franchise has no collections yet.
          </p>
        )}
      </div>
    </main>
  );
}
