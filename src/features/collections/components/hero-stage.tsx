"use client";

import { cn } from "cn";
import {
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type SyntheticEvent,
  useEffect,
  useState,
} from "react";
import { useAmbient } from "@/components/ambient-light";
import { HeroArtwork } from "@/components/hero-artwork";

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
    if (url) setLoaded((list) => (list.includes(url) ? list : [...list, url]));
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

  const shown = active !== null && loaded.includes(active);
  return { active, shown, handlers, layers };
}

const contained = "absolute inset-0 size-full object-cover";

/** Home hero: a default backdrop that strip posters swap while hovered, along with the app's light. */
export function HeroStage({
  labelledBy,
  base,
  ambientSrc,
  children,
}: {
  labelledBy: string;
  base: { src: string; srcSet?: string } | null;
  ambientSrc: string | null;
  children: ReactNode;
}) {
  const { active, handlers, layers } = useBackdropSwap();
  const setAmbient = useAmbient();
  const light = active ?? ambientSrc;
  useEffect(() => setAmbient(light), [setAmbient, light]);

  return (
    <section
      aria-labelledby={labelledBy}
      className="relative isolate"
      {...handlers}
    >
      <HeroArtwork src={base?.src ?? null} srcSet={base?.srcSet} scrim="left">
        {layers(contained)}
      </HeroArtwork>
      {children}
    </section>
  );
}

/**
 * Collection page: no default; a hovered card's backdrop fills the screen behind
 * the content column, but not behind the sidebar, whose text sits on thin glass.
 */
export function PageBackdrop({ children }: { children: ReactNode }) {
  const { shown, handlers, layers } = useBackdropSwap();
  return (
    <div {...handlers}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="sticky top-0 h-svh">
          {layers(contained)}
          <div
            className={cn(
              "absolute inset-0 bg-background/85 transition-opacity duration-500 ease-out motion-reduce:transition-none",
              shown ? "opacity-100" : "opacity-0",
            )}
          />
        </div>
      </div>
      {children}
    </div>
  );
}
