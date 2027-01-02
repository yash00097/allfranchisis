import { resolveImage, tmdbSrcSet } from "@/lib/tmdb/images";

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

/** A card's 2:3 cover, or a placeholder. The caller's box sets the aspect ratio. */
export function CoverImage({
  cover,
  priority,
}: {
  /** A TMDB path or an absolute URL. */
  cover: string | null;
  priority: ImagePriority;
}) {
  const image = resolveImage(cover, "w780");
  const srcSet = tmdbSrcSet(cover, [342, 500, 780]);

  return image ? (
    <img
      src={image}
      {...IMAGE_LOADING[priority]}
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
  );
}
