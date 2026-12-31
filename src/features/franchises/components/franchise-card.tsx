import Link from "next/link";
import { resolveImage, tmdbSrcSet } from "@/lib/tmdb/images";

type ImagePriority = "high" | "eager" | "lazy";

type FranchiseCardProps = {
  franchise: {
    slug: string;
    name: string;
    description: string;
    coverImageUrl: string | null;
    _count: { collections: number };
  };
  imagePriority?: ImagePriority;
};

const IMAGE_LOADING = {
  high: { loading: "eager", fetchPriority: "high" },
  eager: { loading: "eager" },
  lazy: { loading: "lazy", decoding: "async" },
} as const;

// Same grid as CollectionBrowser: 70% (phone) / 3 / 4 per row.
const COVER_SIZES =
  "(min-width: 1280px) 293px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 70vw";

export function FranchiseCard({
  franchise,
  imagePriority = "lazy",
}: FranchiseCardProps) {
  const href = `/franchises/${franchise.slug}`;
  const image = resolveImage(franchise.coverImageUrl, "w780");
  const srcSet = tmdbSrcSet(franchise.coverImageUrl, [342, 500, 780]);
  const count = franchise._count.collections;

  return (
    <Link
      href={href}
      prefetch
      className="group glass-tile tile-lift flex h-full flex-col gap-4 p-2 pb-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
    >
      <div className="aspect-2/3 overflow-hidden bg-muted ring-1 ring-foreground/10 transition-[box-shadow] group-hover:ring-foreground/40">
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
        <h2 className="font-heading font-medium">{franchise.name}</h2>
        <p className="font-mono text-xs text-muted-foreground tabular-nums">
          {count} {count === 1 ? "collection" : "collections"}
        </p>
        <p className="line-clamp-3 text-sm text-muted-foreground">
          {franchise.description}
        </p>
      </div>
    </Link>
  );
}
