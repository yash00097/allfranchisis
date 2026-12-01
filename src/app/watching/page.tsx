import { auth } from "@clerk/nextjs/server";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { WatchingList } from "@/features/library/components/watching-list";
import { listWatchingProgress } from "@/features/library/progress/queries";
import { getCurrentUser } from "@/lib/auth/current-user";
import { resolveImage } from "@/lib/tmdb/images";

export const dynamic = "force-dynamic";

export default async function WatchingPage() {
  await auth.protect();
  const user = await getCurrentUser();
  const rows = user ? await listWatchingProgress(user.id) : [];

  return (
    <main className={PAGE_MAIN_CLASS}>
      <PageHeader
        kicker="Your library"
        title="In Progress"
        description="Collections you are working through"
      />
      <WatchingList
        rows={rows.map((row) => ({
          ...row,
          coverSrc: resolveImage(row.collection.coverImageUrl, "w780"),
        }))}
      />
    </main>
  );
}
