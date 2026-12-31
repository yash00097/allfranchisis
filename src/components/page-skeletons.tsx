import { cn } from "cn";
import { PAGE_MAIN_CLASS } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

function LoadingStatus() {
  return (
    <span role="status" className="sr-only">
      Loading…
    </span>
  );
}

function PosterSkeleton() {
  return (
    <div className="glass-tile flex flex-col gap-4 p-2 pb-4">
      <Skeleton className="aspect-2/3 w-full" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
    </div>
  );
}

/** Mirrors CollectionGrid / the franchise grid: sm:3 / lg:4, 70% width on phones. */
export function CardGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid items-start gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
      {range(count).map((i) => (
        <div key={i} className="mx-auto w-[70%] sm:w-full">
          <PosterSkeleton />
        </div>
      ))}
    </div>
  );
}

function HeaderSkeleton({ long }: { long?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="my-1 h-4 w-24" />
      <Skeleton className="h-12 w-64 sm:h-16" />
      <div className="flex flex-col">
        <Skeleton className="my-1 h-4 w-full max-w-md" />
        {long ? (
          <>
            <Skeleton className="my-1 h-4 w-1/2 max-w-md" />
            <Skeleton className="my-1 h-4 w-1/3 sm:hidden" />
          </>
        ) : null}
      </div>
    </div>
  );
}

/** PageHeader + search + card grid: library pages and /franchises. */
export function ListPageSkeleton({ search = true }: { search?: boolean }) {
  return (
    <main className={PAGE_MAIN_CLASS} aria-busy="true">
      <LoadingStatus />
      {/* /franchises: no search, and a description that wraps. */}
      <HeaderSkeleton long={!search} />
      {search ? <Skeleton className="h-12 w-full max-w-md" /> : null}
      <CardGridSkeleton />
    </main>
  );
}

/** /collections: hero (title, search, spotlight strip), genre chip row, shelves. */
export function CollectionsPageSkeleton() {
  return (
    <main className="flex flex-1 flex-col" aria-busy="true">
      <LoadingStatus />
      <section>
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-12 lg:py-20">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col">
              <Skeleton className="h-12 w-3/4 max-w-3xl sm:h-16" />
              <Skeleton className="h-12 w-1/2 max-w-xl sm:h-16" />
              {/* The headline takes three lines on phones. */}
              <Skeleton className="h-12 w-1/4 sm:hidden" />
            </div>
            <Skeleton className="h-12 w-64 sm:h-6" />
            <Skeleton className="h-12 w-full max-w-xl" />
          </div>
          <div className="home-strip-wrap flex flex-col gap-6 p-4 glass-panel sm:p-6">
            <div className="flex flex-col">
              <Skeleton className="my-1 h-4 w-20" />
              <Skeleton className="my-1 h-6 w-56" />
              <Skeleton className="my-1 h-4 w-40" />
              <Skeleton className="my-1 h-4 w-48" />
              <Skeleton className="mt-3 mb-1 h-4 w-36" />
            </div>
            {/* Same class as the real strip, so the same number of posters fits. */}
            <ul
              aria-hidden="true"
              className="home-strip flex gap-4 overflow-hidden pb-2"
            >
              {range(11).map((i) => (
                <li key={i} className="w-28 shrink-0 sm:w-32">
                  <Skeleton className="mb-2 aspect-2/3" />
                  <Skeleton className="my-1 h-4 w-8" />
                  <Skeleton className="mt-3 mb-1 h-4 w-3/4" />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <div className={cn(PAGE_MAIN_CLASS, "gap-16 py-16")}>
        <div className="flex gap-2 overflow-hidden">
          {range(8).map((i) => (
            <Skeleton key={i} className="h-10 w-24 shrink-0" />
          ))}
        </div>
        {range(2).map((i) => (
          <section key={i} className="flex flex-col gap-6">
            <Skeleton className="h-8 w-48" />
            <CardGridSkeleton count={4} />
          </section>
        ))}
      </div>
    </main>
  );
}

function HeroText({ lines }: { lines: number }) {
  return (
    <div className="flex max-w-3xl flex-col">
      {range(lines).map((i) => (
        <Skeleton key={i} className="my-1 h-4 w-full" />
      ))}
    </div>
  );
}

/** Collection and franchise pages: cover and title on the page's light, then a grid. */
export function HeroPageSkeleton({
  body,
}: {
  body: "media-grid" | "card-grid";
}) {
  return (
    <main className="flex flex-1 flex-col" aria-busy="true">
      <LoadingStatus />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-6 py-16 lg:flex-row lg:items-end">
        <Skeleton className="aspect-2/3 w-40 lg:w-48" />
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <Skeleton className="my-1 h-4 w-28" />
          <div className="flex flex-col gap-2">
            <Skeleton className="my-1 h-4 w-40" />
            <Skeleton className="h-12 w-3/4 max-w-xl sm:h-16" />
            <Skeleton className="my-1 h-4 w-64" />
          </div>
          <HeroText lines={3} />
          {body === "media-grid" ? <Skeleton className="size-12" /> : null}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 pb-16">
        {body === "media-grid" ? (
          <>
            <div className="glass-panel p-6">
              <Skeleton className="my-1 h-4 w-48" />
            </div>
            <div className="flex flex-wrap gap-2">
              {range(5).map((i) => (
                <Skeleton key={i} className="h-10 w-28" />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 lg:grid-cols-4 xl:grid-cols-5">
              {range(10).map((i) => (
                <PosterSkeleton key={i} />
              ))}
            </div>
          </>
        ) : (
          <>
            <Skeleton className="h-12 w-full max-w-md" />
            <CardGridSkeleton />
          </>
        )}
      </div>
    </main>
  );
}

/** Movie and TV pages: back link, then a panel with the poster and facts. */
export function MediaPageSkeleton() {
  return (
    <main className="flex flex-1 flex-col" aria-busy="true">
      <LoadingStatus />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-16">
        <Skeleton className="my-1 h-4 w-40" />
        <div className="glass-panel flex flex-col gap-8 p-6 lg:flex-row">
          <Skeleton className="aspect-2/3 w-48 self-start lg:w-64" />
          <div className="flex min-w-0 max-w-3xl flex-1 flex-col gap-6">
            <Skeleton className="h-12 w-3/4 sm:h-16" />
            <Skeleton className="h-6 w-40" />
            <HeroText lines={3} />
            <HeroText lines={2} />
            <Skeleton className="h-6 w-64" />
          </div>
        </div>
      </div>
    </main>
  );
}
