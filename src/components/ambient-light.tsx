"use client";

import { cn } from "cn";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

const FADE_MS = 500;

const AmbientContext = createContext<(src: string | null) => void>(() => {});

/** The setter for the app's light. `null` leaves the light as it is. */
export const useAmbient = () => useContext(AmbientContext);

/** Lets a Server Component choose the artwork that lights the app. */
export function AmbientSource({ src }: { src: string | null }) {
  const setAmbient = useAmbient();
  useEffect(() => setAmbient(src), [setAmbient, src]);
  return null;
}

/** One light behind the whole app, sidebar included. It outlives navigation. */
export function AmbientProvider({ children }: { children: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const setAmbient = useCallback((next: string | null) => {
    if (next) setSrc(next);
  }, []);

  return (
    <AmbientContext value={setAmbient}>
      <AmbientStage src={src} />
      {children}
    </AmbientContext>
  );
}

// At most two images: the one shown, and the one fading in over it once loaded.
function AmbientStage({ src }: { src: string | null }) {
  const [shown, setShown] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<string | null>(null);
  const [fading, setFading] = useState(false);

  // A newer request replaces an image still loading, but waits for a running fade.
  const next = src === shown ? null : src;
  if (!fading && incoming !== next) setIncoming(next);

  useEffect(() => {
    if (!fading) return;
    const timer = setTimeout(() => {
      setShown(incoming);
      setIncoming(null);
      setFading(false);
    }, FADE_MS);
    return () => clearTimeout(timer);
  }, [fading, incoming]);

  return (
    <div aria-hidden="true" className="ambient-light">
      <div>
        {[shown, incoming].map((url) =>
          url ? (
            <img
              key={url}
              src={url}
              alt=""
              onLoad={() => {
                if (url === incoming) setFading(true);
              }}
              className={cn(
                "transition-opacity duration-500 ease-out motion-reduce:transition-none starting:opacity-0",
                url === incoming && !fading ? "opacity-0" : "opacity-100",
              )}
            />
          ) : null,
        )}
      </div>
    </div>
  );
}
