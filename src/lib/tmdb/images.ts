const TMDB_IMAGE_BASE_URL = "https://image.tmdb.org/t/p";

// Managers paste themoviedb.org image URLs; media.themoviedb.org is unreachable on some networks, so keep only the file path.
const TMDB_IMAGE_URL =
  /^https?:\/\/(?:image\.tmdb\.org|(?:www\.|media\.)?themoviedb\.org)\/t\/p\/[^/]+(\/[^/?#]+)/;

const toTmdbPath = (value: string | null | undefined) =>
  value?.match(TMDB_IMAGE_URL)?.[1] ?? value;

export function tmdbImage(path: string | null | undefined, size = "w500") {
  const file = toTmdbPath(path);
  return file ? `${TMDB_IMAGE_BASE_URL}/${size}${file}` : null;
}

export function resolveImage(value: string | null | undefined, size: string) {
  const file = toTmdbPath(value);
  return file?.startsWith("http") ? file : tmdbImage(file, size);
}

// Absolute URLs come from non-TMDB hosts that have no size variants.
export function tmdbSrcSet(
  path: string | null | undefined,
  widths: readonly number[],
) {
  const file = toTmdbPath(path);
  if (!file || file.startsWith("http")) return undefined;
  return widths.map((w) => `${tmdbImage(file, `w${w}`)} ${w}w`).join(", ");
}
