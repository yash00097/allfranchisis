"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getPrismaClient } from "@/lib/prisma";
import { revalidateLibrary } from "@/features/library/revalidate";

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
