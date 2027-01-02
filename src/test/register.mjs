// Lets `node --test` load server modules: resolves "@/" and swaps modules that
// need Next, Clerk, TMDB or a database for the recorders in stubs.ts.
import { registerHooks } from "node:module";

const STUBBED = new Set([
  "server-only",
  "next/cache",
  "@sentry/nextjs",
  "@/generated/prisma/client",
  "@/lib/auth/collection-manager",
  "@/lib/auth/current-user",
  "@/lib/prisma",
  "@/lib/tmdb",
]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (STUBBED.has(specifier)) {
      return nextResolve(new URL("./stubs.ts", import.meta.url).href, context);
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(
        new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href,
        context,
      );
    }
    return nextResolve(specifier, context);
  },
});
