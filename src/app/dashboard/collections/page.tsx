import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { CollectionManager } from "@/features/collections/components/collection-manager";
import { NoticePage } from "@/components/notice-page";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { isCollectionManager } from "@/lib/auth/collection-manager";
import { listCollectionsForManager } from "@/features/collections";

export const dynamic = "force-dynamic";

export default async function ManageCollectionsPage() {
  await auth.protect();
  const canManageCollections = await isCollectionManager();

  if (!canManageCollections) {
    return (
      <NoticePage
        kicker="Owner workspace"
        title="Collection management is owner-only"
        description="This area is reserved for the collection owner. You can still browse all published collections from the public discovery page."
      >
        <Link href="/collections" className={buttonVariants()}>
          Browse collections
        </Link>
      </NoticePage>
    );
  }

  const collections = await listCollectionsForManager();

  return (
    <main className={PAGE_MAIN_CLASS}>
      <PageHeader
        kicker="Manager workspace"
        title="Manage collections"
        description="Create curated collections and add movies or TV shows from TMDB."
      />
      <CollectionManager
        collections={collections.map((collection) => ({
          id: collection.id,
          name: collection.name,
          slug: collection.slug,
          description: collection.description,
          genres: collection.genres ?? [],
          coverImageUrl: collection.coverImageUrl,
          media: collection.media.map(
            ({ mediaItem, displayOrder, seasonGroups, isRecommended }) => ({
              id: mediaItem.id,
              tmdbId: mediaItem.tmdbId,
              mediaType: mediaItem.mediaType,
              title: mediaItem.title,
              posterPath: mediaItem.posterPath,
              displayOrder,
              isRecommended,
              seasonCount: mediaItem.seasonCount,
              seasonGroups: seasonGroups.map((group) => ({
                id: group.id,
                groupOrder: group.groupOrder,
                displayOrder: group.displayOrder,
                seasonNumbers: group.seasons
                  .map((season) => season.seasonNumber)
                  .sort((left, right) => left - right),
              })),
            }),
          ),
        }))}
      />
    </main>
  );
}
