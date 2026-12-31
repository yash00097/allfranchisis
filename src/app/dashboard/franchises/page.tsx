import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { FranchiseManager } from "@/features/franchises/components/franchise-manager";
import { Badge } from "@/components/ui/badge";
import { NoticePage } from "@/components/notice-page";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { isCollectionManager } from "@/lib/auth/collection-manager";
import { listCollections } from "@/features/collections";
import { listFranchisesForManager } from "@/features/franchises/queries";

export const dynamic = "force-dynamic";

export default async function ManageFranchisesPage() {
  await auth.protect();

  if (!(await isCollectionManager())) {
    return (
      <NoticePage
        kicker="Owner workspace"
        title="Franchise management is owner-only"
        description="This area is reserved for the collection owner. You can still browse all published franchises."
      >
        <Link href="/franchises" className={buttonVariants()}>
          Browse franchises
        </Link>
      </NoticePage>
    );
  }

  const [franchises, collections] = await Promise.all([
    listFranchisesForManager(),
    listCollections(),
  ]);

  return (
    <main className={PAGE_MAIN_CLASS}>
      <PageHeader
        kicker="Manager workspace"
        title="Manage franchises"
        badge={<Badge variant="outline">Beta</Badge>}
        description="Group collections into franchises and set their order."
      />
      <FranchiseManager
        franchises={franchises.map(({ collections, ...franchise }) => ({
          id: franchise.id,
          name: franchise.name,
          slug: franchise.slug,
          description: franchise.description,
          coverImageUrl: franchise.coverImageUrl,
          backdropUrl: franchise.backdropUrl,
          collections: collections.map(({ collection }) => collection),
        }))}
        collections={collections.map(({ id, name }) => ({ id, name }))}
      />
    </main>
  );
}
