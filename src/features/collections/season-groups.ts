import "server-only";

import type { CollectionMediaSeasonGroup } from "@/generated/prisma/client";
import { ExpectedError } from "@/lib/expected-error";
import type { TmdbTv } from "@/lib/tmdb/types";

export type SeasonGroupView = {
  id: string | null;
  groupOrder: number;
  displayOrder: number;
  seasonNumbers: number[];
};

export function availableSeasonNumbers(tv: TmdbTv) {
  const numbers = tv.seasons?.map((season) => season.season_number) ?? [];
  if (!numbers.length && tv.number_of_seasons) {
    numbers.push(
      ...Array.from({ length: tv.number_of_seasons }, (_, index) => index + 1),
    );
  }
  return [...new Set(numbers)]
    .filter((number) => Number.isInteger(number) && number >= 0)
    .sort((left, right) => left - right);
}

export function defaultSeasonGroups(
  seasonNumbers: number[],
  displayOrder: number,
): SeasonGroupView[] {
  return [
    {
      id: null,
      groupOrder: 0,
      displayOrder,
      seasonNumbers: [...seasonNumbers],
    },
  ];
}

export function validateSeasonGroups(
  groups: Array<{ seasons: number[] }>,
  available: number[],
) {
  if (!groups.length)
    throw new ExpectedError("At least one season group is required.");
  const expected = new Set(available);
  const seen = new Set<number>();
  const normalized = groups.map((group) => {
    const seasons = [...new Set(group.seasons)].sort(
      (left, right) => left - right,
    );
    if (!seasons.length)
      throw new ExpectedError("Season groups cannot be empty.");
    for (const season of seasons) {
      if (!expected.has(season) || seen.has(season)) {
        throw new ExpectedError(
          "Season groups must contain each TMDB season exactly once.",
        );
      }
      seen.add(season);
    }
    for (let index = 1; index < seasons.length; index += 1) {
      if (seasons[index] !== seasons[index - 1] + 1) {
        throw new ExpectedError(
          "Season groups must contain contiguous seasons.",
        );
      }
    }
    return seasons;
  });
  if (seen.size !== expected.size) {
    throw new ExpectedError(
      "Season groups must contain each TMDB season exactly once.",
    );
  }
  return normalized;
}

export function mapSeasonGroups(
  groups: Array<
    Pick<CollectionMediaSeasonGroup, "id" | "groupOrder" | "displayOrder"> & {
      seasons: Array<{ seasonNumber: number }>;
    }
  >,
  available: number[],
  fallbackDisplayOrder: number,
) {
  if (!groups.length)
    return defaultSeasonGroups(available, fallbackDisplayOrder);
  return groups
    .map((group) => ({
      id: group.id,
      groupOrder: group.groupOrder,
      displayOrder: group.displayOrder,
      seasonNumbers: group.seasons
        .map((season) => season.seasonNumber)
        .sort((left, right) => left - right),
    }))
    .sort((left, right) => left.displayOrder - right.displayOrder);
}

// A new season joins the group holding the season before it, so every group stays
// contiguous and the split can still be saved. Specials (0) have no season before
// them and join the group with the earliest season.
export function appendNewSeasons(
  groups: SeasonGroupView[],
  available: number[],
): SeasonGroupView[] {
  const known = new Set(groups.flatMap((group) => group.seasonNumbers));
  const newSeasons = available.filter((season) => !known.has(season));
  if (!newSeasons.length) return groups;
  if (!groups.length) return defaultSeasonGroups(available, 0);

  const next = groups.map((group) => ({
    ...group,
    seasonNumbers: [...group.seasonNumbers],
  }));
  for (const season of newSeasons) {
    const placed = next.flatMap((group) => group.seasonNumbers);
    const earlier = placed.filter((number) => number < season);
    const neighbor = earlier.length
      ? Math.max(...earlier)
      : Math.min(...placed);
    const target =
      next.find((group) => group.seasonNumbers.includes(neighbor)) ?? next[0];
    target.seasonNumbers.push(season);
    target.seasonNumbers.sort((left, right) => left - right);
  }
  return next;
}
