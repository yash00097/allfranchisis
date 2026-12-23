import Link from "next/link";
import { WatchCard } from "@/features/library/watch/components/watch-card";
import type { WatchCardData } from "@/features/library/watch/queries";

const ROW_LIMIT = 6;

// No WatchProvider here: the page keeps it mounted so Undo survives the last card leaving.
export function ContinueWatching({ cards }: { cards: WatchCardData[] }) {
  if (!cards.length) return null;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-heading text-2xl font-medium">Continue watching</h2>
        <Link
          href="/watching"
          prefetch
          className="text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          See all
        </Link>
      </div>
      <div
        role="region"
        aria-label="Continue watching"
        className="grid auto-cols-[85%] grid-flow-col gap-6 overflow-x-auto snap-x pb-2 sm:auto-cols-[calc((100%_-_1.5rem)/2)] lg:auto-cols-[calc((100%_-_3rem)/3)]"
      >
        {cards.slice(0, ROW_LIMIT).map((card) => (
          <div key={card.slug} className="snap-start">
            <WatchCard card={card} />
          </div>
        ))}
      </div>
    </section>
  );
}
