import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import {
  HeroSearch,
  HideWhileSearching,
} from "@/features/collections/components/collections-search";
import { HeroStage } from "@/features/collections/components/hero-stage";
import type { getLandingData } from "@/features/collections";
import {
  type CollectionOrderSummary,
  formatYearSpan,
  mostVotedBackdrop,
} from "@/features/collections/home-rules";
import { buildEntries } from "@/features/library/watch/rules";
import { tmdbImage, tmdbSrcSet } from "@/lib/tmdb/images";

export type Spotlight = NonNullable<
  Awaited<ReturnType<typeof getLandingData>>["featured"]
>;
type Stats = Awaited<ReturnType<typeof getLandingData>>["stats"];

const STRIP_LENGTH = 10;

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function CollectionsHero({
  stats,
  spotlight,
  summary,
}: {
  stats: Stats | null;
  spotlight: Spotlight | null;
  summary: CollectionOrderSummary | undefined;
}) {
  const source = spotlight
    ? mostVotedBackdrop(spotlight.media.map(({ mediaItem }) => mediaItem))
    : null;
  const backdrop = tmdbImage(source, "w1280");
  const counts: [number, string, string][] = stats
    ? [
        [stats.collectionCount, "collection", "collections"],
        [stats.movieCount, "movie", "movies"],
        [stats.showCount, "series", "series"],
      ]
    : [];
  const statLine = counts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => plural(n, one, many))
    .join(" · ");

  return (
    <HeroStage
      labelledBy="collections-hero-title"
      base={
        backdrop
          ? { src: backdrop, srcSet: tmdbSrcSet(source, [780, 1280]) }
          : null
      }
      ambientSrc={tmdbImage(source, "w300")}
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-12 lg:py-20">
        <div className="flex flex-col gap-6">
          <h1
            id="collections-hero-title"
            style={rise(0)}
            className="home-rise max-w-3xl font-heading text-4xl font-medium tracking-tight sm:text-6xl"
          >
            Every franchise, in the order to watch it
          </h1>
          {statLine ? (
            <p
              style={rise(1)}
              className="home-rise font-mono text-sm text-muted-foreground tabular-nums"
            >
              {statLine}
            </p>
          ) : null}
          <HeroSearch style={rise(2)} />
        </div>
        {spotlight?.media.length ? (
          <HideWhileSearching>
            <SpotlightOrder spotlight={spotlight} summary={summary} />
          </HideWhileSearching>
        ) : null}
      </div>
    </HeroStage>
  );
}

function SpotlightOrder({
  spotlight,
  summary,
}: {
  spotlight: Spotlight;
  summary: CollectionOrderSummary | undefined;
}) {
  const { slug, name, _count } = spotlight;
  const span = summary
    ? formatYearSpan(summary.yearStart, summary.yearEnd)
    : null;
  const all = buildEntries(spotlight.media);
  const entries = all.slice(0, STRIP_LENGTH);

  return (
    <div
      style={rise(3)}
      className="home-strip-wrap home-rise glass-panel flex flex-col gap-6 p-4 sm:p-6"
    >
      <div className="flex flex-col">
        <p className="text-sm text-muted-foreground">Spotlight</p>
        <h2 className="font-heading text-2xl font-medium">{name}</h2>
        <p className="font-mono text-xs text-muted-foreground tabular-nums">
          {plural(_count.media, "title", "titles")}
          {span ? ` · ${span}` : null}
        </p>
        {summary?.firstTitle ? (
          <p className="text-sm">
            Starts with {summary.firstTitle}
            {summary.firstYear ? ` (${summary.firstYear})` : null}
          </p>
        ) : null}
        <Link
          href={`/collections/${slug}`}
          prefetch
          className="mt-2 inline-flex w-fit items-center gap-2 text-sm text-foreground underline decoration-primary underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          See the watch order
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ol
        data-backdrop-group
        aria-label={`${name} watch order`}
        className="home-strip flex snap-x gap-4 overflow-x-auto pb-2"
      >
        {entries.map(({ key, seasonLabel, source }, index) => {
          const { mediaItem } = source;
          const poster = tmdbImage(mediaItem.posterPath, "w185");
          const type = mediaItem.mediaType === "MOVIE" ? "movie" : "tv";
          const hoverBackdrop = tmdbImage(mediaItem.backdropPath, "w1280");
          return (
            <li
              key={key}
              data-backdrop={hoverBackdrop ?? undefined}
              className="w-28 shrink-0 snap-start sm:w-32"
            >
              <Link
                href={`/collections/${slug}/media/${type}/${mediaItem.tmdbId}`}
                className="group flex flex-col gap-2 outline-none"
              >
                <div className="aspect-2/3 overflow-hidden bg-muted ring-1 ring-foreground/10 transition-transform group-hover:ring-foreground/40 group-focus-visible:ring-2 group-focus-visible:ring-ring motion-safe:group-hover:-translate-y-2">
                  {poster ? (
                    <img
                      src={poster}
                      srcSet={tmdbSrcSet(mediaItem.posterPath, [185, 342])}
                      sizes="128px"
                      loading="eager"
                      alt=""
                      className="size-full object-cover"
                    />
                  ) : null}
                </div>
                <span className="flex flex-col text-xs">
                  <span className="font-mono text-muted-foreground tabular-nums">
                    #{String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="line-clamp-1 decoration-primary underline-offset-4 group-hover:underline">
                    {mediaItem.title}
                    {seasonLabel ? ` · ${seasonLabel}` : null}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
        {/* Always last: on mouse screens it stays visible while posters that do not fit are hidden. */}
        <li className="w-28 shrink-0 snap-start sm:w-32">
          <Link
            href={`/collections/${slug}`}
            aria-label={`See all ${all.length} entries of ${name}`}
            className="flex aspect-2/3 items-center justify-center border border-foreground/15 text-sm transition-colors hover:border-foreground/40"
          >
            See all {all.length}
          </Link>
        </li>
      </ol>
    </div>
  );
}
