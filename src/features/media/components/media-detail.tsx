import { ArrowLeft, CalendarDays, Clapperboard, Tv } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AmbientSource } from "@/components/ambient-light";
import { HeroArtwork } from "@/components/hero-artwork";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  getMovieDetails,
  getTvDetails,
  getTvSeasonDetails,
  tmdbImage,
  tmdbSrcSet,
} from "@/lib/tmdb";

type MediaDetailViewProps = {
  mediaType: string;
  tmdbId: number;
  season?: string;
  /**
   * Prefix for links rendered inside the view. Empty at the root media route;
   * `/collections/<slug>` when browsed inside a collection, so season switches
   * and the back link stay within that collection.
   */
  basePath?: string;
  backHref: string;
  backLabel: string;
};

function formatDate(value: string | undefined) {
  if (!value) return "Unavailable";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : date.toLocaleDateString("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      });
}

export async function MediaDetailView({
  mediaType,
  tmdbId,
  season: rawSeason,
  basePath = "",
  backHref,
  backLabel,
}: MediaDetailViewProps) {
  if (!["movie", "tv"].includes(mediaType)) notFound();

  if (mediaType === "movie") {
    const movie = await getMovieDetails(tmdbId);
    return (
      <MediaShell
        title={movie.title}
        backdropPath={movie.backdrop_path}
        posterPath={movie.poster_path}
        backHref={backHref}
        backLabel={backLabel}
      >
        <div className="flex flex-wrap gap-2">
          <Badge>
            <Clapperboard /> Movie
          </Badge>
          <Badge variant="outline">
            TMDB {movie.vote_average?.toFixed(1) ?? "N/A"}
          </Badge>
        </div>
        <p>{movie.overview || "No overview is available."}</p>
        <MediaFacts
          items={[
            ["Release date", formatDate(movie.release_date)],
            [
              "Runtime",
              movie.runtime ? `${movie.runtime} minutes` : "Unavailable",
            ],
            ["Vote count", String(movie.vote_count ?? "Unavailable")],
          ]}
        />
        <GenreList genres={movie.genres?.map((genre) => genre.name) ?? []} />
      </MediaShell>
    );
  }

  const tv = await getTvDetails(tmdbId);
  const requestedSeason = Number(rawSeason ?? 1);
  const seasonNumber =
    Number.isInteger(requestedSeason) &&
    requestedSeason >= 0 &&
    requestedSeason <= (tv.number_of_seasons ?? 0)
      ? requestedSeason
      : 1;
  const season = await getTvSeasonDetails(tmdbId, seasonNumber);
  return (
    <MediaShell
      title={tv.name}
      backdropPath={tv.backdrop_path}
      posterPath={tv.poster_path}
      episodes={
        <section className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-heading text-2xl font-medium">
              Season {season.season_number}
            </h2>
            <div className="flex flex-wrap gap-2">
              {Array.from(
                { length: tv.number_of_seasons ?? 0 },
                (_, index) => index + 1,
              ).map((number) => (
                <Link
                  key={number}
                  href={`${basePath}/media/tv/${tmdbId}?season=${number}`}
                  className={buttonVariants({
                    size: "sm",
                    variant: number === seasonNumber ? "default" : "outline",
                  })}
                >
                  {number}
                </Link>
              ))}
            </div>
          </div>
          <div className="grid gap-4">
            {season.episodes?.map((episode) => (
              <article key={episode.id} className="glass-tile flex gap-4 p-4">
                <div className="hidden aspect-video w-40 shrink-0 overflow-hidden bg-muted sm:block">
                  {episode.still_path ? (
                    <img
                      src={tmdbImage(episode.still_path, "w300") ?? undefined}
                      loading="lazy"
                      decoding="async"
                      width={300}
                      height={169}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col">
                  <p className="text-xs text-muted-foreground">
                    Episode {episode.episode_number} ·{" "}
                    {formatDate(episode.air_date)}
                  </p>
                  <h3 className="font-medium">
                    {episode.name || "Untitled episode"}
                  </h3>
                  <p className="max-w-prose text-sm text-muted-foreground">
                    {episode.overview || "No episode overview is available."}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    TMDB rating: {episode.vote_average?.toFixed(1) ?? "N/A"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      }
      backHref={backHref}
      backLabel={backLabel}
    >
      <div className="flex flex-wrap gap-2">
        <Badge>
          <Tv /> TV show
        </Badge>
        <Badge variant="outline">
          TMDB {tv.vote_average?.toFixed(1) ?? "N/A"}
        </Badge>
      </div>
      <p>{tv.overview || "No overview is available."}</p>
      <MediaFacts
        items={[
          ["First air date", formatDate(tv.first_air_date)],
          ["Seasons", String(tv.number_of_seasons ?? "Unavailable")],
          ["Episodes", String(tv.number_of_episodes ?? "Unavailable")],
          ["Vote count", String(tv.vote_count ?? "Unavailable")],
        ]}
      />
      <GenreList genres={tv.genres?.map((genre) => genre.name) ?? []} />
    </MediaShell>
  );
}

function MediaShell({
  title,
  backdropPath,
  posterPath,
  backHref,
  backLabel,
  episodes,
  children,
}: {
  title: string;
  backdropPath: string | null | undefined;
  posterPath: string | null | undefined;
  backHref: string;
  backLabel: string;
  episodes?: ReactNode;
  children: ReactNode;
}) {
  const poster = tmdbImage(posterPath, "w500");
  return (
    <main className="flex flex-1 flex-col">
      <AmbientSource
        src={tmdbImage(backdropPath, "w300") ?? tmdbImage(posterPath, "w342")}
      />
      <section className="relative isolate">
        <HeroArtwork
          src={tmdbImage(backdropPath, "w1280")}
          srcSet={tmdbSrcSet(backdropPath, [780, 1280])}
          scrim="full"
        />
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 py-16">
          <Link
            href={backHref}
            className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" /> {backLabel}
          </Link>
          <div className="glass-panel flex flex-col gap-8 p-6 lg:flex-row">
            {poster ? (
              <img
                src={poster}
                fetchPriority="high"
                alt={`${title} poster`}
                className="aspect-2/3 w-48 self-start object-cover ring-1 ring-foreground/10 lg:w-64"
              />
            ) : null}
            <div className="flex min-w-0 max-w-3xl flex-col gap-6">
              <h1 className="font-heading text-4xl font-medium tracking-tight wrap-anywhere sm:text-6xl">
                {title}
              </h1>
              {children}
            </div>
          </div>
        </div>
      </section>
      {episodes ? (
        <div className="mx-auto w-full max-w-7xl px-6 pb-16">{episodes}</div>
      ) : null}
    </main>
  );
}

function MediaFacts({ items }: { items: string[][] }) {
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div
          key={label}
          className="flex items-center gap-2 text-muted-foreground"
        >
          <CalendarDays className="size-4" />{" "}
          <span>
            {label}: {value}
          </span>
        </div>
      ))}
    </div>
  );
}

function GenreList({ genres }: { genres: string[] }) {
  return genres.length ? (
    <div className="flex flex-wrap gap-2">
      {genres.map((genre) => (
        <Badge key={genre} variant="outline">
          {genre}
        </Badge>
      ))}
    </div>
  ) : null;
}
