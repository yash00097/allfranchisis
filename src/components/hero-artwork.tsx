import { cn } from "cn";
import type { ReactNode } from "react";

/**
 * Artwork behind a hero, faded into the app's light. Its parent must be
 * `relative isolate`. Scrims keep text readable over any image, even pure white
 * or black: `left` for text beside the art, `full` for text across it.
 */
export function HeroArtwork({
  src,
  srcSet,
  scrim,
  children,
}: {
  src: string | null;
  srcSet?: string;
  scrim: "left" | "full";
  children?: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-x-0 top-0 -z-10 mask-b-from-30% mask-b-to-90%",
        // Long pages must not stretch the artwork.
        scrim === "full" ? "h-[min(100%,48rem)]" : "h-full",
      )}
    >
      <div className="absolute inset-0 opacity-40 dark:opacity-30">
        {src ? (
          <img
            src={src}
            srcSet={srcSet}
            sizes="100vw"
            loading="eager"
            fetchPriority="high"
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        ) : null}
        {children}
      </div>
      <div
        className={cn(
          "absolute inset-0 bg-background/65",
          scrim === "left" &&
            "sm:bg-transparent sm:bg-linear-to-r sm:from-background/90 sm:to-transparent",
        )}
      />
    </div>
  );
}
