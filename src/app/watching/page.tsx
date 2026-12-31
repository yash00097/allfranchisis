import { auth } from "@clerk/nextjs/server";
import { AmbientSource } from "@/components/ambient-light";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { WatchLibrary } from "@/features/library/watch/components/watch-library";
import { listWatchLibrary } from "@/features/library/watch/queries";
import { getCurrentUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function WatchingPage() {
  await auth.protect();
  const user = await getCurrentUser();
  const cards = user ? await listWatchLibrary(user.id, "WATCHING") : [];

  return (
    <main className={PAGE_MAIN_CLASS}>
      <AmbientSource src={cards[0]?.coverSrc ?? null} />
      <PageHeader
        kicker="Your library"
        title="In Progress"
        description="Collections you are working through"
      />
      <WatchLibrary
        cards={cards}
        emptyTitle="Nothing in progress"
        emptyDescription="Open a collection and mark it as In Progress to see it here."
      />
    </main>
  );
}
