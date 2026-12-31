import { auth } from "@clerk/nextjs/server";
import { AmbientSource } from "@/components/ambient-light";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { WatchLibrary } from "@/features/library/watch/components/watch-library";
import { listWatchLibrary } from "@/features/library/watch/queries";
import { getCurrentUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function WatchedPage() {
  await auth.protect();
  const user = await getCurrentUser();
  const cards = user ? await listWatchLibrary(user.id, "WATCHED") : [];

  return (
    <main className={PAGE_MAIN_CLASS}>
      <AmbientSource src={cards[0]?.coverSrc ?? null} />
      <PageHeader
        kicker="Your library"
        title="Completed"
        description="Collections you have finished"
      />
      <WatchLibrary
        cards={cards}
        emptyTitle="Nothing completed yet"
        emptyDescription="Open a collection and mark it as Completed to see it here."
      />
    </main>
  );
}
