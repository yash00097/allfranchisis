"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { invalidateCollections } from "@/features/collections/cache";
import { MediaType, Prisma } from "@/generated/prisma/client";
import { requireCollectionManager } from "@/lib/auth/collection-manager";
import { sanitizeCollectionGenres } from "@/features/collections/genres";
import {
  appendNewSeasons,
  availableSeasonNumbers,
  mapSeasonGroups,
  type SeasonGroupView,
  validateSeasonGroups,
} from "@/features/collections/season-groups";
import { ExpectedError } from "@/lib/expected-error";
import { parseStringArray, slugify, text } from "@/lib/form-data";
import { getPrismaClient } from "@/lib/prisma";
import { isUniqueViolation } from "@/lib/prisma-errors";
import { getMovieDetails, getTvDetails, searchTmdb } from "@/lib/tmdb";
import { TmdbError } from "@/lib/tmdb/errors";

// Expected failures are returned, not thrown: Next redacts thrown messages in production.
export type CollectionActionResult = { error?: string };
type Failure = { error: string };

const STALE_ORDER = "Collection order is out of date. Refresh and try again.";

// For actions whose failures start deep in a call or must roll back a transaction.
async function returnExpected<T>(work: () => Promise<T>): Promise<T | Failure> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof ExpectedError)) throw error;
    if (error instanceof TmdbError) Sentry.captureException(error);
    return { error: error.message };
  }
}

function parseJson<T>(parse: () => T, message: string): T {
  try {
    return parse();
  } catch {
    throw new ExpectedError(message);
  }
}

function dateOrNull(value: string | undefined) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function collectionFields(formData: FormData) {
  const name = text(formData, "name");
  return {
    name,
    slug: slugify(text(formData, "slug") || name),
    description: text(formData, "description"),
    genres: sanitizeCollectionGenres(formData.getAll("genres").map(String)),
    coverImageUrl: text(formData, "coverImageUrl") || null,
  };
}

// Every page that lists collections. Callers that change none of the library
// pages (setMediaRecommended) revalidate their own shorter list.
function refreshCollections() {
  invalidateCollections();
  revalidatePath("/collections");
  revalidatePath("/favorites");
  revalidatePath("/watchlist");
  revalidatePath("/dashboard/collections");
}

function mediaKey(mediaItemId: string) {
  return `media:${mediaItemId}`;
}

function groupKey(groupId: string) {
  return `group:${groupId}`;
}

// Sets displayOrder = position in `keys` with one UPDATE per table, not one
// per row. Returns the number of rows updated.
async function writeDisplayOrder(
  tx: Prisma.TransactionClient,
  collectionId: string,
  keys: string[],
) {
  const groups = { ids: [] as string[], orders: [] as number[] };
  const media = { ids: [] as string[], orders: [] as number[] };
  keys.forEach((key, order) => {
    const target = key.startsWith("group:") ? groups : media;
    target.ids.push(key.slice(key.indexOf(":") + 1));
    target.orders.push(order);
  });
  // Sequential: statements on one transaction connection run one at a time anyway.
  const groupCount = groups.ids.length
    ? await tx.$executeRaw`
            UPDATE "CollectionMediaSeasonGroup" AS g
            SET "displayOrder" = v.ord, "updatedAt" = now()
            FROM unnest(${groups.ids}::text[], ${groups.orders}::int[]) AS v(id, ord)
            WHERE g."id" = v.id AND g."collectionId" = ${collectionId}`
    : 0;
  const mediaCount = media.ids.length
    ? await tx.$executeRaw`
            UPDATE "CollectionMedia" AS m
            SET "displayOrder" = v.ord
            FROM unnest(${media.ids}::text[], ${media.orders}::int[]) AS v(id, ord)
            WHERE m."collectionId" = ${collectionId} AND m."mediaItemId" = v.id`
    : 0;
  return groupCount + mediaCount;
}

async function getVisibleCollectionEntries(
  tx: Prisma.TransactionClient,
  collectionId: string,
) {
  const rows = await tx.collectionMedia.findMany({
    where: { collectionId },
    include: {
      seasonGroups: { orderBy: { displayOrder: "asc" } },
    },
    orderBy: { displayOrder: "asc" },
  });
  return rows
    .flatMap((row) =>
      row.seasonGroups.length
        ? row.seasonGroups.map((group) => ({
            key: groupKey(group.id),
            displayOrder: group.displayOrder,
          }))
        : [{ key: mediaKey(row.mediaItemId), displayOrder: row.displayOrder }],
    )
    .sort((left, right) => left.displayOrder - right.displayOrder)
    .map((entry) => entry.key);
}

async function saveCollection(
  write: () => Promise<unknown>,
): Promise<CollectionActionResult> {
  try {
    await write();
  } catch (error) {
    if (isUniqueViolation(error))
      return { error: "A collection with this slug already exists." };
    throw error;
  }
  refreshCollections();
  return {};
}

export async function createCollection(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  const data = collectionFields(formData);
  if (!data.name || !data.description || !data.slug)
    return { error: "Name, slug, and description are required." };

  return saveCollection(() => getPrismaClient().collection.create({ data }));
}

export async function updateCollection(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  const id = text(formData, "id");
  const data = collectionFields(formData);
  if (!id || !data.name || !data.description || !data.slug)
    return { error: "Collection fields are required." };

  return saveCollection(() =>
    getPrismaClient().collection.update({ where: { id }, data }),
  );
}

export async function deleteCollection(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  const id = text(formData, "id");
  if (!id) return { error: "Collection ID is required." };
  await getPrismaClient().collection.delete({ where: { id } });
  refreshCollections();
  return {};
}

export type MediaSearchResult = {
  id: number;
  mediaType: "MOVIE" | "TV";
  title: string;
  overview: string;
  posterPath: string | null;
  releaseDate: string;
  voteAverage: number | null;
};

export async function searchCollectionMedia(
  query: string,
  page = 1,
): Promise<Failure | { error?: undefined; results: MediaSearchResult[] }> {
  await requireCollectionManager();
  return returnExpected(async () => {
    const response = await searchTmdb(query, page);
    const results = response.results
      .filter(
        (result) => result.media_type === "movie" || result.media_type === "tv",
      )
      .map((result) => ({
        id: result.id,
        mediaType:
          result.media_type === "movie" ? ("MOVIE" as const) : ("TV" as const),
        title: result.title || result.name || "Untitled",
        overview: result.overview || "",
        posterPath: result.poster_path || null,
        releaseDate: result.release_date || result.first_air_date || "",
        voteAverage: result.vote_average ?? null,
      }));
    return { results };
  });
}

export async function addMediaToCollection(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  return returnExpected(async () => {
    const collectionId = text(formData, "collectionId");
    const tmdbId = Number(text(formData, "tmdbId"));
    const mediaType = text(formData, "mediaType") as MediaType;
    if (
      !collectionId ||
      !Number.isInteger(tmdbId) ||
      tmdbId <= 0 ||
      ![MediaType.MOVIE, MediaType.TV].includes(mediaType)
    ) {
      throw new ExpectedError("Invalid media selection.");
    }

    const movie =
      mediaType === MediaType.MOVIE ? await getMovieDetails(tmdbId) : null;
    const tv = mediaType === MediaType.TV ? await getTvDetails(tmdbId) : null;
    const details = movie ?? tv;
    const title = movie?.title ?? tv?.name;
    if (!details || !title)
      throw new ExpectedError("TMDB returned incomplete media metadata.");
    const genres = details.genres?.map((genre) => genre.name) ?? [];
    const isAnimated = genres.some(
      (genre) => genre.toLowerCase() === "animation",
    );
    const prisma = getPrismaClient();
    const metadata = {
      title,
      overview: details.overview || null,
      posterPath: details.poster_path || null,
      backdropPath: details.backdrop_path || null,
      releaseDate: dateOrNull(
        mediaType === MediaType.MOVIE
          ? details.release_date
          : details.first_air_date,
      ),
      genres,
      runtime: movie?.runtime ?? null,
      seasonCount: tv?.number_of_seasons ?? null,
      episodeCount: tv?.number_of_episodes ?? null,
      voteAverage: details.vote_average ?? null,
      voteCount: details.vote_count ?? null,
      isAnimated,
    };
    const mediaItem = await prisma.mediaItem.upsert({
      where: { tmdbId_mediaType: { tmdbId, mediaType } },
      update: metadata,
      create: { tmdbId, mediaType, ...metadata },
    });

    const existing = await prisma.collectionMedia.count({
      where: { collectionId },
    });
    await prisma.collectionMedia.upsert({
      where: {
        collectionId_mediaItemId: { collectionId, mediaItemId: mediaItem.id },
      },
      update: {},
      create: {
        collectionId,
        mediaItemId: mediaItem.id,
        displayOrder: existing,
      },
    });
    await touchCollection(collectionId);
    refreshCollections();
    return {};
  });
}

async function loadTvParent(
  collectionId: string,
  mediaItemId: string,
  notTvMessage: string,
) {
  const parent = await getPrismaClient().collectionMedia.findUnique({
    where: { collectionId_mediaItemId: { collectionId, mediaItemId } },
    include: {
      mediaItem: true,
      seasonGroups: {
        include: { seasons: true },
        orderBy: { displayOrder: "asc" },
      },
    },
  });
  if (!parent || parent.mediaItem.mediaType !== MediaType.TV)
    throw new ExpectedError(notTvMessage);
  return parent;
}

export async function saveSeasonSeparation(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  return returnExpected(async () => {
    const collectionId = text(formData, "collectionId");
    const mediaItemId = text(formData, "mediaItemId");
    const rawGroups = parseJson<unknown>(
      () => JSON.parse(text(formData, "groups")),
      "Invalid season grouping.",
    );
    if (
      !collectionId ||
      !mediaItemId ||
      !Array.isArray(rawGroups) ||
      rawGroups.some(
        (group) =>
          !group ||
          typeof group !== "object" ||
          !("seasons" in group) ||
          !Array.isArray(group.seasons) ||
          group.seasons.some((season: unknown) => !Number.isInteger(season)),
      )
    ) {
      throw new ExpectedError("Invalid season grouping.");
    }

    const parent = await loadTvParent(
      collectionId,
      mediaItemId,
      "Only TV media can be separated by season.",
    );

    const tv = await getTvDetails(parent.mediaItem.tmdbId);
    const seasonNumbers = availableSeasonNumbers(tv);
    const groups = validateSeasonGroups(
      rawGroups.map((group) => ({
        seasons: (group as { seasons: number[] }).seasons,
      })),
      seasonNumbers,
    );

    await getPrismaClient().$transaction(async (tx) => {
      const visibleEntries = await getVisibleCollectionEntries(
        tx,
        collectionId,
      );
      const oldKeys = parent.seasonGroups.length
        ? parent.seasonGroups.map((group) => groupKey(group.id))
        : [mediaKey(mediaItemId)];
      const firstOldIndex = visibleEntries.findIndex((key) =>
        oldKeys.includes(key),
      );
      if (firstOldIndex < 0)
        throw new ExpectedError("Collection media entry was not found.");

      await tx.collectionMediaSeasonGroup.deleteMany({
        where: { collectionId, mediaItemId },
      });
      const groupIds = groups.map(() => crypto.randomUUID());
      await tx.collectionMediaSeasonGroup.createMany({
        data: groupIds.map((id, groupOrder) => ({
          id,
          collectionId,
          mediaItemId,
          groupOrder,
          displayOrder: firstOldIndex + groupOrder,
        })),
      });
      await tx.collectionMediaSeason.createMany({
        data: groupIds.flatMap((groupId, groupOrder) =>
          groups[groupOrder].map((seasonNumber) => ({ groupId, seasonNumber })),
        ),
      });

      const nextEntries = visibleEntries.filter(
        (key) => !oldKeys.includes(key),
      );
      nextEntries.splice(firstOldIndex, 0, ...groupIds.map(groupKey));
      await writeDisplayOrder(tx, collectionId, nextEntries);
      await tx.mediaItem.update({
        where: { id: mediaItemId },
        data: {
          title: tv.name,
          overview: tv.overview || null,
          posterPath: tv.poster_path || null,
          backdropPath: tv.backdrop_path || null,
          releaseDate: dateOrNull(tv.first_air_date),
          seasonCount: tv.number_of_seasons ?? null,
          episodeCount: tv.number_of_episodes ?? null,
          voteAverage: tv.vote_average ?? null,
          voteCount: tv.vote_count ?? null,
        },
      });
    });

    await touchCollection(collectionId);
    refreshCollections();
    return {};
  });
}

export async function refreshTvSeasonSeparation(
  formData: FormData,
): Promise<
  | Failure
  | { error?: undefined; seasonNumbers: number[]; groups: SeasonGroupView[] }
> {
  await requireCollectionManager();
  return returnExpected(async () => {
    const collectionId = text(formData, "collectionId");
    const mediaItemId = text(formData, "mediaItemId");
    const prisma = getPrismaClient();
    const parent = await loadTvParent(
      collectionId,
      mediaItemId,
      "Only TV media can be refreshed by season.",
    );

    const tv = await getTvDetails(parent.mediaItem.tmdbId);
    const available = availableSeasonNumbers(tv);
    const current = mapSeasonGroups(
      parent.seasonGroups,
      available,
      parent.displayOrder,
    );
    const next = appendNewSeasons(current, available);
    const known = new Set(current.flatMap((group) => group.seasonNumbers));
    // An unsplit show has one unsaved group (null id) that already holds every season.
    const added = next.flatMap(({ id, seasonNumbers }) =>
      id === null
        ? []
        : seasonNumbers
            .filter((season) => !known.has(season))
            .map((seasonNumber) => ({ groupId: id, seasonNumber })),
    );

    if (added.length) {
      await prisma.$transaction([
        prisma.collectionMediaSeason.createMany({
          data: added,
          skipDuplicates: true,
        }),
        prisma.mediaItem.update({
          where: { id: mediaItemId },
          data: {
            seasonCount: tv.number_of_seasons ?? null,
            episodeCount: tv.number_of_episodes ?? null,
            updatedAt: new Date(),
          },
        }),
        touchCollection(collectionId),
      ]);
    } else {
      await prisma.mediaItem.update({
        where: { id: mediaItemId },
        data: {
          seasonCount: tv.number_of_seasons ?? null,
          episodeCount: tv.number_of_episodes ?? null,
        },
      });
    }

    refreshCollections();
    return { seasonNumbers: available, groups: next };
  });
}

// Discovery's "Recently added & updated" row sorts by Collection.updatedAt; join writes don't touch it.
function touchCollection(id: string) {
  return getPrismaClient().collection.update({
    where: { id },
    data: { updatedAt: new Date() },
  });
}

export async function removeMediaFromCollection(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  const collectionId = text(formData, "collectionId");
  const mediaItemId = text(formData, "mediaItemId");
  await getPrismaClient().collectionMedia.delete({
    where: { collectionId_mediaItemId: { collectionId, mediaItemId } },
  });
  await touchCollection(collectionId);
  refreshCollections();
  return {};
}

export async function setMediaRecommended(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  const collectionId = text(formData, "collectionId");
  const mediaItemId = text(formData, "mediaItemId");
  const recommended = text(formData, "recommended");
  if (recommended !== "true" && recommended !== "false")
    return { error: "Invalid recommended state." };
  await getPrismaClient().collectionMedia.update({
    where: { collectionId_mediaItemId: { collectionId, mediaItemId } },
    data: { isRecommended: recommended === "true" },
  });
  await touchCollection(collectionId);
  invalidateCollections();
  revalidatePath("/collections");
  revalidatePath("/dashboard/collections");
  return {};
}

export async function reorderCollectionMedia(
  formData: FormData,
): Promise<CollectionActionResult> {
  await requireCollectionManager();
  return returnExpected(async () => {
    const collectionId = text(formData, "collectionId");
    const invalidOrder = "Invalid collection order.";
    const submitted = parseJson(
      () =>
        parseStringArray(
          text(formData, "mediaKeys") || text(formData, "mediaItemIds"),
          invalidOrder,
        ),
      invalidOrder,
    );
    const prisma = getPrismaClient();
    const rows = await prisma.collectionMedia.findMany({
      where: { collectionId },
      include: { seasonGroups: true },
    });
    const expected = rows.flatMap((row) =>
      row.seasonGroups.length
        ? row.seasonGroups.map((group) => groupKey(group.id))
        : [mediaKey(row.mediaItemId)],
    );
    const normalizedSubmitted = submitted.map((key) =>
      key.startsWith("media:") || key.startsWith("group:")
        ? key
        : mediaKey(key),
    );
    if (
      normalizedSubmitted.length !== expected.length ||
      new Set(normalizedSubmitted).size !== expected.length ||
      normalizedSubmitted.some((key) => !expected.includes(key))
    ) {
      throw new ExpectedError(STALE_ORDER);
    }
    await prisma.$transaction(
      async (tx) => {
        const updated = await writeDisplayOrder(
          tx,
          collectionId,
          normalizedSubmitted,
        );
        // A row deleted since validation: roll back, as the per-row updates did.
        if (updated !== normalizedSubmitted.length) {
          throw new ExpectedError(STALE_ORDER);
        }
      },
      { maxWait: 10_000, timeout: 20_000 },
    );
    await touchCollection(collectionId);
    refreshCollections();
    return {};
  });
}
