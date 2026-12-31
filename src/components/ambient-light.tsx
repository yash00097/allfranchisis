import type { ReactNode } from "react";

/**
 * The page's light source. Needs `data-surface="glass"` and `isolate` on the
 * page's `<main>`, or the opaque content column covers it.
 */
export function AmbientLight({
  src,
  children,
}: {
  src: string | null;
  children?: ReactNode;
}) {
  return (
    <div aria-hidden="true" className="ambient-light">
      <div>
        {src ? <img src={src} alt="" /> : null}
        {children}
      </div>
    </div>
  );
}
