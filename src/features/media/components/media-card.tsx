import { cn } from "cn";
import Link from "next/link";
import { tmdbImage, tmdbSrcSet } from "@/lib/tmdb/images";
import type { MediaType } from "@/generated/prisma/client";

type MediaCardProps = {
  media: {
    displayOrder?: number;
    seasonLabel?: string | null;
    tmdbId: number;
    mediaType: MediaType;
    title: string;
    posterPath: string | null;
    releaseDate: Date | null;
    voteAverage: number | null;
    isAnimated: boolean;
  };
  /** When set, links stay inside the collection so the back link returns there. */
  collectionSlug?: string;
  /** 1-based position in the collection's watch order. */
  position?: number;
  recommended?: boolean;
  /** Dims entries outside the viewer's watch plan. */
  muted?: boolean;
};

export function MediaCard({
  media,
  position,
  collectionSlug,
  recommended,
  muted,
}: MediaCardProps) {
  const year = media.releaseDate?.getUTCFullYear();
  const path = `/media/${media.mediaType.toLowerCase()}/${media.tmdbId}`;
  const meta = [
    position ? `#${String(position).padStart(2, "0")}` : null,
    year ?? null,
    media.mediaType === "MOVIE" ? "Movie" : "TV show",
    media.isAnimated ? "Animated" : null,
  ].filter(Boolean);

  return (
    <Link
      href={collectionSlug ? `/collections/${collectionSlug}${path}` : path}
      className="group glass-tile flex h-full flex-col gap-4 p-2 pb-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
    >
      <div
        className={cn(
          "relative aspect-2/3 overflow-hidden bg-muted ring-1 ring-foreground/10 transition-[box-shadow] group-hover:ring-foreground/40",
          // The poster dims, not the text, which must stay readable.
          muted && "opacity-50",
        )}
      >
        {media.posterPath ? (
          <img
            src={tmdbImage(media.posterPath, "w500") ?? undefined}
            srcSet={tmdbSrcSet(media.posterPath, [342, 500, 780])}
            sizes="(min-width: 1280px) 230px, (min-width: 1024px) 25vw, 50vw"
            width={500}
            height={750}
            loading="lazy"
            decoding="async"
            alt={`${media.title} poster`}
            className="size-full object-contain"
          />
        ) : (
          <div className="flex size-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
            No poster image
          </div>
        )}
        {recommended ? (
          <span className="absolute bottom-2 left-2 bg-primary px-2 text-xs font-medium text-primary-foreground">
            Recommended
          </span>
        ) : null}
      </div>
      <div className="flex flex-col">
        <h2 className="line-clamp-2 font-heading font-medium">
          {media.title}
          {media.seasonLabel ? ` (${media.seasonLabel})` : ""}
        </h2>
        <p className="flex flex-wrap justify-between gap-x-2 font-mono text-xs text-muted-foreground tabular-nums">
          <span>{meta.join(" · ")}</span>
          {media.voteAverage != null ? (
            <span className="shrink-0">
              TMDB {media.voteAverage.toFixed(1)}
            </span>
          ) : null}
        </p>
      </div>
    </Link>
  );
}
