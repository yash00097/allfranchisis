"use client";

import { cn } from "cn";
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
  useState,
} from "react";

// Items carry `data-backdrop` (an image URL) inside a `data-backdrop-group`;
// hovering or focusing one fades the backdrop to it.
function useBackdropSwap() {
  const [active, setActive] = useState<string | null>(null);
  // Every backdrop hovered so far stays mounted, so moving back is an instant cross-fade.
  const [visited, setVisited] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string[]>([]);

  const track = (target: EventTarget | null) => {
    const element = target instanceof Element ? target : null;
    const url = element
      ?.closest("[data-backdrop]")
      ?.getAttribute("data-backdrop");
    if (url) {
      setActive(url);
      setVisited((list) => (list.includes(url) ? list : [...list, url]));
    } else if (!element?.closest("[data-backdrop-group]")) {
      // Gaps between items belong to the group: keep the backdrop until the pointer leaves it.
      setActive(null);
    }
  };
  const markLoaded = (event: SyntheticEvent<HTMLImageElement>) => {
    const url = event.currentTarget.dataset.url;
    if (url) setLoaded((list) => [...list, url]);
  };

  const handlers = {
    onPointerOver: (event: PointerEvent) => {
      // A tap navigates; skip loading a backdrop nobody will see.
      if (event.pointerType !== "touch") track(event.target);
    },
    onPointerLeave: () => setActive(null),
    onFocus: (event: FocusEvent) => track(event.target),
    onBlur: (event: FocusEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
    },
  };
  const layers = (className: string) =>
    visited.map((url) => (
      <img
        key={url}
        src={url}
        data-url={url}
        onLoad={markLoaded}
        alt=""
        className={cn(
          className,
          "transition-opacity duration-500 ease-out motion-reduce:transition-none",
          url === active && loaded.includes(url) ? "opacity-100" : "opacity-0",
        )}
      />
    ));

  return { handlers, layers };
}

const contained = "absolute inset-0 -z-10 size-full object-cover";

/** Home hero: a default backdrop that strip posters swap while hovered. */
export function HeroStage({
  labelledBy,
  base,
  children,
}: {
  labelledBy: string;
  base: { src: string; srcSet?: string } | null;
  children: ReactNode;
}) {
  const { handlers, layers } = useBackdropSwap();
  return (
    <section
      aria-labelledby={labelledBy}
      className="relative isolate overflow-hidden border-b border-foreground/10"
      {...handlers}
    >
      {base ? (
        <img
          src={base.src}
          srcSet={base.srcSet}
          sizes="100vw"
          loading="eager"
          fetchPriority="high"
          alt=""
          className={contained}
        />
      ) : null}
      {layers(contained)}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-background/80"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-linear-to-t from-background"
      />
      {children}
    </section>
  );
}

/**
 * Collection page: no default; a hovered card's backdrop fills the viewport
 * behind the page. Needs an `isolate` ancestor, or the opaque content column covers it.
 */
export function PageBackdrop({ children }: { children: ReactNode }) {
  const { handlers, layers } = useBackdropSwap();
  return (
    <div {...handlers}>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10"
      >
        {layers("absolute inset-0 size-full object-cover")}
        <div className="absolute inset-0 bg-background/85" />
      </div>
      {children}
    </div>
  );
}
