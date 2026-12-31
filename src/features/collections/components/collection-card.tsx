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
    // `after:` fills the gap a lifted tile leaves, so hovering its bottom edge does not flicker.
    <Link
      href={href}
      prefetch
      className="group flex flex-col gap-3 outline-none glass:h-full glass:gap-4 glass:p-2 glass:pb-4 glass:glass-tile glass:transition-transform glass:focus-visible:outline-2 glass:focus-visible:outline-solid glass:focus-visible:outline-offset-2 glass:focus-visible:outline-ring motion-safe:glass:hover:-translate-y-2 glass:relative glass:hover:after:absolute glass:hover:after:inset-x-0 glass:hover:after:top-full glass:hover:after:h-2"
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
      <div className="flex flex-col gap-1 glass:gap-0">
        <h2 className="font-heading text-lg leading-snug font-medium transition-colors group-hover:text-primary glass:group-hover:text-foreground">
          {collection.name}
        </h2>
        <p className="flex items-center gap-2 font-mono text-xs text-muted-foreground tabular-nums glass:flex-wrap glass:gap-y-0">
          <span>
            {count} {count === 1 ? "title" : "titles"}
            {span ? (
              <>
                {" · "}
                <span className="glass:whitespace-nowrap">{span}</span>
              </>
            ) : null}
          </span>
          {collection.status ? (
            <span className="flex items-center gap-1.5 font-sans glass:gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 glass:size-2",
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
