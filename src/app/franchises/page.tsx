import { Layers } from "lucide-react";
import { AmbientSource } from "@/components/ambient-light";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { imagePriorityFor } from "@/features/collections/components/collection-card";
import { Badge } from "@/components/ui/badge";
import { FranchiseCard } from "@/features/franchises/components/franchise-card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { listFranchises } from "@/features/franchises/queries";
import { resolveImage } from "@/lib/tmdb/images";

export const dynamic = "force-dynamic";

export default async function FranchisesPage() {
  const franchises = await listFranchises();

  return (
    <main className={PAGE_MAIN_CLASS}>
      <AmbientSource src={resolveImage(franchises[0]?.coverImageUrl, "w342")} />
      <PageHeader
        kicker="Explore"
        title="Franchises"
        badge={<Badge variant="outline">Beta</Badge>}
        description="Universes that bring related collections together. Franchises are in beta; collections are the main way to browse for now."
      />
      {franchises.length ? (
        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
          {franchises.map((franchise, index) => (
            <div key={franchise.slug} className="mx-auto w-[70%] sm:w-full">
              <FranchiseCard
                franchise={franchise}
                imagePriority={imagePriorityFor(index)}
              />
            </div>
          ))}
        </div>
      ) : (
        <Empty className="min-h-80">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Layers />
            </EmptyMedia>
            <EmptyTitle>No franchises yet</EmptyTitle>
            <EmptyDescription>
              Franchises will appear here once they are created.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </main>
  );
}
