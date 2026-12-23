import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import {
  HeroSearch,
  HideWhileSearching,
} from "@/features/collections/components/collections-search";
import type { getLandingData } from "@/features/collections";
import {
  type CollectionOrderSummary,
  formatYearSpan,
} from "@/features/collections/home-rules";
import { buildEntries } from "@/features/library/watch/rules";
import { resolveImage, tmdbImage, tmdbSrcSet } from "@/lib/tmdb/images";

export type Spotlight = NonNullable<
  Awaited<ReturnType<typeof getLandingData>>["featured"]
>;
type Stats = Awaited<ReturnType<typeof getLandingData>>["stats"];

const STRIP_LENGTH = 10;

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

// Sized TMDB images first: external backdrops have no variants and the backdrop is the LCP image.
// Without one, the most-voted title is the most recognisable face of the collection.
function backdropSource({ backdropUrl, media }: Spotlight) {
  if (tmdbSrcSet(backdropUrl, [780])) return backdropUrl;
  const [best] = media
    .filter(({ mediaItem }) => mediaItem.backdropPath)
    .sort(
      (a, b) => (b.mediaItem.voteCount ?? 0) - (a.mediaItem.voteCount ?? 0),
    );
  return best?.mediaItem.backdropPath ?? backdropUrl;
}

export function CollectionsHero({
  stats,
  spotlight,
  summary,
}: {
  stats: Stats | null;
  spotlight: Spotlight | null;
  summary: CollectionOrderSummary | undefined;
}) {
  const source = spotlight ? backdropSource(spotlight) : null;
  const backdrop = resolveImage(source, "w1280");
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
    <section
      aria-labelledby="collections-hero-title"
      className="relative isolate overflow-hidden border-b border-foreground/10"
    >
      {backdrop ? (
        <>
          <img
            src={backdrop}
            srcSet={tmdbSrcSet(source, [780, 1280])}
            sizes="100vw"
            loading="eager"
            fetchPriority="high"
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-background/80"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-linear-to-t from-background"
          />
        </>
      ) : null}
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-6 py-12 lg:py-20">
        <div className="flex flex-col gap-5">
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
          <div style={rise(2)} className="home-rise">
            <HeroSearch />
          </div>
        </div>
        {spotlight?.media.length ? (
          <HideWhileSearching>
            <SpotlightOrder spotlight={spotlight} summary={summary} />
          </HideWhileSearching>
        ) : null}
      </div>
    </section>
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
    <div className="home-strip-wrap flex flex-col gap-5">
      <div style={rise(3)} className="home-rise flex flex-col gap-1">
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
          className="mt-1 inline-flex w-fit items-center gap-1.5 text-sm text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          See the watch order
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ol
        aria-label={`${name} watch order`}
        style={rise(4)}
        className="home-rise home-strip flex snap-x gap-4 overflow-x-auto pb-2"
      >
        {entries.map(({ key, seasonLabel, source }, index) => {
          const { mediaItem } = source;
          const poster = tmdbImage(mediaItem.posterPath, "w185");
          const type = mediaItem.mediaType === "MOVIE" ? "movie" : "tv";
          return (
            <li key={key} className="w-28 shrink-0 snap-start sm:w-32">
              <Link
                href={`/collections/${slug}/media/${type}/${mediaItem.tmdbId}`}
                className="group flex flex-col gap-2 outline-none"
              >
                <div className="aspect-2/3 overflow-hidden bg-muted ring-1 ring-foreground/10 transition-transform group-hover:ring-foreground/40 group-focus-visible:ring-2 group-focus-visible:ring-ring motion-safe:group-hover:-translate-y-1">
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
                  <span className="line-clamp-1 group-hover:text-primary">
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
            className="flex aspect-2/3 items-center justify-center border border-foreground/15 text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground"
          >
            See all {all.length}
          </Link>
        </li>
      </ol>
    </div>
  );
}
