"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { requireCurrentUser } from "@/lib/auth/current-user";
import { getPrismaClient } from "@/lib/prisma";
import { revalidateLibrary } from "@/features/library/revalidate";

type Result = { error: string | null };
type Membership = { userId: string; collectionId: string };

// Adds or removes one collection in a per-user list. `add` and `remove` must be
// idempotent: a repeated click sends the same state twice.
async function setMembership(
  formData: FormData,
  {
    field,
    failure,
    add,
    remove,
    refresh,
  }: {
    field: "favorite" | "watchlist";
    failure: string;
    add: (key: Membership) => Promise<unknown>;
    remove: (key: Membership) => Promise<unknown>;
    refresh: (slug: string) => void;
  },
): Promise<Result> {
  const user = await requireCurrentUser();
  const rawSlug = formData.get("slug");
  const member = formData.get(field);
  const slug = typeof rawSlug === "string" ? rawSlug.trim() : "";

  if (!slug) return { error: "Collection is required." };
  if (member !== "true" && member !== "false")
    return { error: `Invalid ${field} state.` };

  try {
    const collection = await getPrismaClient().collection.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!collection) return { error: "Collection not found." };

    const key = { userId: user.id, collectionId: collection.id };
    await (member === "true" ? add(key) : remove(key));
  } catch (error) {
    Sentry.captureException(error);
    return { error: failure };
  }

  refresh(slug);
  return { error: null };
}

export async function setCollectionFavorite(
  formData: FormData,
): Promise<Result> {
  return setMembership(formData, {
    field: "favorite",
    failure: "Could not update favorites. Please try again.",
    add: (key) =>
      getPrismaClient().userCollectionFavorite.createMany({
        data: [key],
        skipDuplicates: true,
      }),
    remove: (key) =>
      getPrismaClient().userCollectionFavorite.deleteMany({ where: key }),
    // Favorites also rank the "Most favorited" shelf.
    refresh: (slug) => revalidateLibrary([slug]),
  });
}

export async function setCollectionWatchlist(
  formData: FormData,
): Promise<Result> {
  return setMembership(formData, {
    field: "watchlist",
    failure: "Could not update watchlist. Please try again.",
    add: (key) =>
      getPrismaClient().userCollectionWatchlist.createMany({
        data: [key],
        skipDuplicates: true,
      }),
    remove: (key) =>
      getPrismaClient().userCollectionWatchlist.deleteMany({ where: key }),
    refresh: (slug) => {
      revalidatePath(`/collections/${slug}`);
      revalidatePath("/watchlist");
    },
  });
}
