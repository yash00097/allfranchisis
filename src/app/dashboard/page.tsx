import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { PAGE_MAIN_CLASS, PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { isCollectionManager } from "@/lib/auth/collection-manager";
import { getCurrentUser } from "@/lib/auth/current-user";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  await auth.protect();
  const user = await getCurrentUser();
  const canManageCollections = await isCollectionManager();

  return (
    <main className={PAGE_MAIN_CLASS}>
      <PageHeader
        kicker="Authenticated workspace"
        title={`Welcome, ${user?.name}`}
        description="Your Clerk account is connected to your local profile."
      />
      {canManageCollections ? (
        <div className="flex flex-wrap gap-4">
          <Link
            href="/dashboard/collections"
            className={`${buttonVariants()} w-fit`}
          >
            Manage collections
          </Link>
          <Link
            href="/dashboard/franchises"
            className={`${buttonVariants({ variant: "outline" })} w-fit`}
          >
            Manage franchises (beta)
          </Link>
        </div>
      ) : null}
    </main>
  );
}
