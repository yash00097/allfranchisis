import type { BrowserCollection } from "@/features/collections/components/collection-browser";
import { CollectionCard } from "@/features/collections/components/collection-card";

export function CollectionShelf({
  title,
  collections,
  eager = false,
}: {
  title: string;
  collections: BrowserCollection[];
  eager?: boolean;
}) {
  return (
    <section className="flex flex-col gap-6">
      <h2 className="font-heading text-2xl font-medium">{title}</h2>
      <div
        role="region"
        aria-label={title}
        // Padding inside the scroller, so it does not clip tile shadows and the hover lift.
        className="-mx-6 -mt-2 -mb-8 grid snap-x snap-mandatory scroll-px-6 auto-cols-[60%] grid-flow-col gap-6 overflow-x-auto px-6 pt-2 pb-8 sm:auto-cols-[calc((100%_-_3rem)/3)] lg:auto-cols-[calc((100%_-_4.5rem)/4)] xl:auto-cols-[calc((100%_-_6rem)/5)]"
      >
        {collections.map((collection, index) => (
          <div key={collection.slug} className="snap-start">
            <CollectionCard
              collection={collection}
              imagePriority={eager && index < 4 ? "eager" : "lazy"}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
