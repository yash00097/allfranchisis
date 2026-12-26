"use client";

import { cn } from "cn";
import { type ReactNode, type SyntheticEvent, useState } from "react";

// Strip items carry `data-backdrop`; hovering or focusing one fades the hero to it.
const layer = "absolute inset-0 -z-10 size-full object-cover";

export function HeroStage({
  labelledBy,
  base,
  children,
}: {
  labelledBy: string;
  base: { src: string; srcSet?: string } | null;
  children: ReactNode;
}) {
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
    } else if (!element?.closest("ol")) {
      // Gaps between posters belong to the list: keep the backdrop until the pointer leaves it.
      setActive(null);
    }
  };
  const markLoaded = (event: SyntheticEvent<HTMLImageElement>) => {
    const url = event.currentTarget.dataset.url;
    if (url) setLoaded((list) => [...list, url]);
  };

  return (
    <section
      aria-labelledby={labelledBy}
      className="relative isolate overflow-hidden border-b border-foreground/10"
      onPointerOver={(event) => {
        // A tap navigates; skip loading a backdrop nobody will see.
        if (event.pointerType !== "touch") track(event.target);
      }}
      onPointerLeave={() => setActive(null)}
      onFocus={(event) => track(event.target)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setActive(null);
      }}
    >
      {base ? (
        <img
          src={base.src}
          srcSet={base.srcSet}
          sizes="100vw"
          loading="eager"
          fetchPriority="high"
          alt=""
          className={layer}
        />
      ) : null}
      {visited.map((url) => (
        <img
          key={url}
          src={url}
          data-url={url}
          onLoad={markLoaded}
          alt=""
          className={cn(
            layer,
            "transition-opacity duration-500 ease-out motion-reduce:transition-none",
            url === active && loaded.includes(url)
              ? "opacity-100"
              : "opacity-0",
          )}
        />
      ))}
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
