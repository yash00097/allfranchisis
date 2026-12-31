import Link from "next/link";
import { cn } from "cn";
import { resolveImage, tmdbSrcSet } from "@/lib/tmdb/images";
import {
  type CollectionOrderSummary,
  formatYearSpan,
} from "@/features/collections/home-rules";
import { WATCH_STATUS_LABELS } from "@/features/library/watch/rules";

type CollectionCardProps = {
  collection: {
    slug: string;
    name: string;
    genres: string[];
    coverImageUrl: string | null;
    _count: { media: number };
    status?: "WATCHING" | "WATCHED" | null;
    isFavorite?: boolean;
    order?: CollectionOrderSummary;
  };
  imagePriority?: ImagePriority;
};

export type ImagePriority = "high" | "eager" | "lazy";

const IMAGE_LOADING = {
  high: { loading: "eager", fetchPriority: "high" },
  eager: { loading: "eager" },
  lazy: { loading: "lazy", decoding: "async" },
} as const;

// Cards are laid out 70% (phone) / 3 / 4 per row inside max-w-7xl minus px-6.
const COVER_SIZES =
  "(min-width: 1280px) 293px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 70vw";

// First visible row loads eagerly; card 0 is the measured LCP element on /collections.
export const imagePriorityFor = (index: number): ImagePriority =>
  index === 0 ? "high" : index < 4 ? "eager" : "lazy";

export function CollectionCard({
  collection,
  imagePriority = "lazy",
}: CollectionCardProps) {
  const href = `/collections/${collection.slug}`;
  const count = collection._count.media;
  const image = resolveImage(collection.coverImageUrl, "w780");
  const srcSet = tmdbSrcSet(collection.coverImageUrl, [342, 500, 780]);
  const { order } = collection;
  const span = order ? formatYearSpan(order.yearStart, order.yearEnd) : null;

  return (
    <Link
      href={href}
      prefetch
      className="group glass-tile tile-lift flex h-full flex-col gap-4 p-2 pb-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
    >
      <div className="aspect-[2/3] overflow-hidden bg-muted ring-1 ring-foreground/10 transition-[box-shadow] group-hover:ring-foreground/40 group-focus-visible:ring-2 group-focus-visible:ring-ring">
        {image ? (
          <img
            src={image}
            {...IMAGE_LOADING[imagePriority]}
            {...(srcSet && {
              srcSet,
              sizes: COVER_SIZES,
              width: 500,
              height: 750,
            })}
            alt=""
            className="size-full object-contain"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
            No cover image
          </div>
        )}
      </div>
      <div className="flex flex-col">
        <h2 className="font-heading text-base font-medium">
          {collection.name}
        </h2>
        <p className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-muted-foreground tabular-nums">
          <span>
            {count} {count === 1 ? "title" : "titles"}
            {span ? (
              <>
                {" · "}
                <span className="whitespace-nowrap">{span}</span>
              </>
            ) : null}
          </span>
          {collection.status ? (
            <span className="flex items-center gap-2 font-sans">
              <span
                aria-hidden="true"
                className={cn(
                  "size-2",
                  collection.status === "WATCHING"
                    ? "bg-primary"
                    : "bg-muted-foreground",
                )}
              />
              {WATCH_STATUS_LABELS[collection.status]}
            </span>
          ) : null}
        </p>
        {order ? (
          order.firstTitle ? (
            <p className="line-clamp-1 text-xs text-muted-foreground">
              Starts with {order.firstTitle}
              {order.firstYear ? ` (${order.firstYear})` : null}
            </p>
          ) : null
        ) : collection.genres.length ? (
          <p className="line-clamp-1 text-xs text-muted-foreground">
            {collection.genres.join(" · ")}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
