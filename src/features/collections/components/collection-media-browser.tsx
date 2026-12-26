"use client";

import { CalendarDays, ListOrdered, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { TickButton } from "@/features/library/watch/components/tick-button";
import type { EntryWatch } from "@/features/library/watch/rules";
import { MediaCard } from "@/features/media/components/media-card";
import type { MediaType } from "@/generated/prisma/client";
import { tmdbImage } from "@/lib/tmdb/images";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const filters = [
  { value: "ALL", label: "All" },
  { value: "RECOMMENDED", label: "Recommended" },
  { value: "MOVIE", label: "Movies" },
  { value: "TV", label: "TV shows" },
  { value: "ANIMATED_MOVIE", label: "Animated movies" },
  { value: "ANIMATED_TV", label: "Animated series" },
] as const;

const sorts = [
  { value: "ORDER", label: "Collection order", icon: ListOrdered },
  { value: "RELEASE", label: "Release date", icon: CalendarDays },
  { value: "RATING", label: "TMDB rating", icon: Star },
] as const;

type Filter = (typeof filters)[number]["value"];
type Sort = (typeof sorts)[number]["value"];

type MediaEntry = {
  key: string;
  displayOrder: number;
  seasonLabel: string | null;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: Date | null;
  voteAverage: number | null;
  isAnimated: boolean;
  isRecommended: boolean;
};

export function CollectionMediaBrowser({
  media,
  collectionSlug,
  watch,
}: {
  media: MediaEntry[];
  collectionSlug: string;
  watch?: Record<string, EntryWatch>;
}) {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sort, setSort] = useState<Sort>("ORDER");
  // `media` arrives in watch order, so the index is each title's position in it.
  const positions = useMemo(
    () => new Map(media.map((item, index) => [item.key, index + 1])),
    [media],
  );
  const visibleMedia = useMemo(() => {
    const filtered = media.filter((item) => {
      if (filter === "ALL") return true;
      if (filter === "RECOMMENDED") return item.isRecommended;
      if (filter === "MOVIE") return item.mediaType === "MOVIE";
      if (filter === "TV") return item.mediaType === "TV";
      if (filter === "ANIMATED_MOVIE")
        return item.mediaType === "MOVIE" && item.isAnimated;
      return item.mediaType === "TV" && item.isAnimated;
    });

    return [...filtered].sort((left, right) => {
      if (sort === "RELEASE")
        return (
          (right.releaseDate?.getTime() ?? 0) -
          (left.releaseDate?.getTime() ?? 0)
        );
      if (sort === "RATING")
        return (right.voteAverage ?? -1) - (left.voteAverage ?? -1);
      return 0;
    });
  }, [filter, media, sort]);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 border-y border-foreground/10 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Media type filters"
        >
          {filters
            .filter(
              (option) =>
                option.value !== "RECOMMENDED" ||
                media.some((item) => item.isRecommended),
            )
            .map((option) => (
              <Button
                key={option.value}
                type="button"
                variant={filter === option.value ? "default" : "outline"}
                size="sm"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
              </Button>
            ))}
        </div>
        <Select
          value={sort}
          onValueChange={(value) => value && setSort(value as Sort)}
        >
          <SelectTrigger aria-label="Sort media" className="min-w-44">
            <SelectValue>
              {(value: Sort) => {
                const { label, icon: Icon } =
                  sorts.find((option) => option.value === value) ?? sorts[0];
                return (
                  <>
                    <Icon className="text-muted-foreground" />
                    {label}
                  </>
                );
              }}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="end" alignItemWithTrigger={false}>
            {sorts.map(({ value, label, icon: Icon }) => (
              <SelectItem key={value} value={value}>
                <Icon className="text-muted-foreground" />
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {visibleMedia.length ? (
        <div
          data-backdrop-group
          className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4 xl:grid-cols-5"
        >
          {visibleMedia.map((item) => {
            const entry = watch?.[item.key];
            return (
              <div
                key={item.key}
                data-backdrop={
                  tmdbImage(item.backdropPath, "w1280") ?? undefined
                }
                className="relative"
              >
                <MediaCard
                  media={item}
                  position={positions.get(item.key)}
                  collectionSlug={collectionSlug}
                  recommended={item.isRecommended && filter !== "RECOMMENDED"}
                  muted={!!entry && !entry.inPlan}
                />
                {entry?.inPlan ? (
                  <TickButton
                    slug={collectionSlug}
                    entry={entry.ref}
                    label={entry.label}
                    watched={entry.watched}
                    variant="overlay"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <Empty className="min-h-64 border border-foreground/10">
          <EmptyHeader>
            <EmptyTitle>No titles match this filter</EmptyTitle>
            <EmptyDescription>Try another media type.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </section>
  );
}
