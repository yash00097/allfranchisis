import Link from "next/link";
import { CoverImage, type ImagePriority } from "@/components/cover-image";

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

export function FranchiseCard({
  franchise,
  imagePriority = "lazy",
}: FranchiseCardProps) {
  const href = `/franchises/${franchise.slug}`;
  const count = franchise._count.collections;

  return (
    <Link
      href={href}
      prefetch
      className="group glass-tile tile-lift flex h-full flex-col gap-4 p-2 pb-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
    >
      <div className="aspect-2/3 overflow-hidden bg-muted ring-1 ring-foreground/10 transition-[box-shadow] group-hover:ring-foreground/40">
        <CoverImage cover={franchise.coverImageUrl} priority={imagePriority} />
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
