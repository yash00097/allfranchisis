import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { DISCOVERY_TAG } from "@/features/collections/cache";

// Status and progress changes move "Most watched" counts and every library page.
export function revalidateLibrary(slugs: string[]) {
  revalidateTag(DISCOVERY_TAG, { expire: 0 });
  revalidatePath("/collections");
  for (const slug of new Set(slugs)) revalidatePath(`/collections/${slug}`);
  revalidatePath("/watching");
  revalidatePath("/watched");
  revalidatePath("/favorites");
  revalidatePath("/watchlist");
  revalidatePath("/franchises", "layout");
}

// Ticks and plan edits that leave status unchanged touch only the detail page and
// /watching; discovery counts, status badges and /watched are unaffected.
export function revalidateProgress(slug: string) {
  revalidatePath(`/collections/${slug}`);
  revalidatePath("/watching");
}
