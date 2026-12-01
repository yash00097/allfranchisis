"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getPrismaClient } from "@/lib/prisma";
import { buildEntries, planRows } from "@/features/library/progress/rules";
import { revalidateLibrary } from "@/features/library/revalidate";
import { isWatchStatus } from "@/features/library/watch-status/types";

const CLEAR = "NONE";

export async function setCollectionStatus(formData: FormData): Promise<void> {
  const user = await requireCurrentUser();

  const rawSlug = formData.get("slug");
  const rawStatus = formData.get("status");
  const slug = typeof rawSlug === "string" ? rawSlug.trim() : "";
  const status = typeof rawStatus === "string" ? rawStatus.trim() : "";

  if (!slug) throw new Error("Collection is required.");
  if (status !== CLEAR && !isWatchStatus(status))
    throw new Error("Invalid watch status.");

  const prisma = getPrismaClient();
  const collection = await prisma.collection.findUnique({
    where: { slug },
    select: {
      id: true,
      media: {
        orderBy: { displayOrder: "asc" },
        select: {
          mediaItemId: true,
          displayOrder: true,
          isRecommended: true,
          seasonGroups: {
            orderBy: { displayOrder: "asc" },
            select: {
              id: true,
              displayOrder: true,
              seasons: { select: { seasonNumber: true } },
            },
          },
        },
      },
    },
  });
  if (!collection) throw new Error("Collection not found.");

  if (status === CLEAR) {
    const key = { userId: user.id, collectionId: collection.id };
    await prisma.$transaction([
      prisma.userCollectionStatus.deleteMany({ where: key }),
      prisma.userCollectionPlanItem.deleteMany({ where: key }),
    ]);
  } else if (isWatchStatus(status)) {
    const key = { userId: user.id, collectionId: collection.id };
    if (status === "WATCHED") {
      // Direct Completed: tick every title in the background, drop any plan, show no toggles.
      const rows = planRows(buildEntries(collection.media));
      const data = { status, scope: "ALL", trackProgress: false } as const;
      await prisma.$transaction([
        prisma.userCollectionStatus.upsert({
          where: { userId_collectionId: key },
          update: data,
          create: { ...key, ...data },
        }),
        prisma.userCollectionPlanItem.deleteMany({ where: key }),
        prisma.userMediaProgress.createMany({
          data: rows.map((row) => ({ userId: user.id, ...row })),
          skipDuplicates: true,
        }),
      ]);
    } else {
      await prisma.userCollectionStatus.upsert({
        where: { userId_collectionId: key },
        update: { status },
        create: { ...key, status },
      });
    }
  }

  revalidateLibrary([slug]);
}

export async function setCollectionFavorite(
  formData: FormData,
): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const rawSlug = formData.get("slug");
  const favorite = formData.get("favorite");
  const slug = typeof rawSlug === "string" ? rawSlug.trim() : "";

  if (!slug) return { error: "Collection is required." };
  if (favorite !== "true" && favorite !== "false")
    return { error: "Invalid favorite state." };

  try {
    const prisma = getPrismaClient();
    const collection = await prisma.collection.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!collection) return { error: "Collection not found." };

    const key = { userId: user.id, collectionId: collection.id };
    if (favorite === "true") {
      await prisma.userCollectionFavorite.createMany({
        data: [key],
        skipDuplicates: true,
      });
    } else {
      await prisma.userCollectionFavorite.deleteMany({ where: key });
    }
  } catch (error) {
    Sentry.captureException(error);
    return { error: "Could not update favorites. Please try again." };
  }

  revalidateLibrary([slug]);
  return { error: null };
}

export async function setCollectionWatchlist(
  formData: FormData,
): Promise<{ error: string | null }> {
  const user = await requireCurrentUser();
  const rawSlug = formData.get("slug");
  const watchlist = formData.get("watchlist");
  const slug = typeof rawSlug === "string" ? rawSlug.trim() : "";

  if (!slug) return { error: "Collection is required." };
  if (watchlist !== "true" && watchlist !== "false")
    return { error: "Invalid watchlist state." };

  try {
    const prisma = getPrismaClient();
    const collection = await prisma.collection.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!collection) return { error: "Collection not found." };

    const key = { userId: user.id, collectionId: collection.id };
    if (watchlist === "true") {
      await prisma.userCollectionWatchlist.createMany({
        data: [key],
        skipDuplicates: true,
      });
    } else {
      await prisma.userCollectionWatchlist.deleteMany({ where: key });
    }
  } catch (error) {
    Sentry.captureException(error);
    return { error: "Could not update watchlist. Please try again." };
  }

  revalidatePath(`/collections/${slug}`);
  revalidatePath("/watchlist");
  return { error: null };
}
