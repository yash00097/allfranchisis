"use client";

import { Search } from "lucide-react";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { WatchCard } from "@/features/library/watch/components/watch-card";
import { WatchProvider } from "@/features/library/watch/components/watch-provider";
import type { WatchCardData } from "@/features/library/watch/queries";

export function WatchLibrary({
  cards,
  emptyTitle,
  emptyDescription,
}: {
  cards: WatchCardData[];
  emptyTitle: string;
  emptyDescription: string;
}) {
  // The provider wraps the empty state too: Undo must survive the last card.
  return (
    <WatchProvider>
      {cards.length ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,21rem),1fr))] gap-6">
          {cards.map((card) => (
            <WatchCard key={card.slug} card={card} />
          ))}
        </div>
      ) : (
        <Empty className="min-h-64">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>{emptyTitle}</EmptyTitle>
            <EmptyDescription>{emptyDescription}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </WatchProvider>
  );
}
