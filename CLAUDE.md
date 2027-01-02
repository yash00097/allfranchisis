# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

`AGENTS.md` is the source of truth for architecture, phases, and agent rules. The sections below add commands, data flow, and gotchas that are not obvious from the roadmap file.

## Commands

```bash
npm run dev          # Next.js dev server (rewrites the nextjs-agent-rules block in AGENTS.md)
npm run build        # prisma generate && next build
npm start            # serve production build
npm run lint         # biome check (NOT eslint)
npm run format       # biome format --write
npm run typecheck    # tsc --noEmit
npm test             # node --test (pure rules + Server Actions on stubs from src/test/)
npm run db:generate  # prisma generate
npm run db:validate  # prisma validate
# WARNING: .env DATABASE_URL is production. db:migrate before the new code is deployed drops a column live status reads need (AGENTS.md §4).
npm run db:migrate   # prisma migrate dev
npx prisma migrate deploy   # apply migrations (needs DATABASE_URL)
npx prisma studio           # browse DB
```

Validation = `npm test` + `npm run typecheck` + `npm run lint` + `npm run build`; DB-touching checks additionally need a live `DATABASE_URL`. Tests cover the pure rules and the collection, library and watch Server Actions. `src/test/register.mjs` swaps Next, Clerk, TMDB and Prisma for recorders, so tests never reach the database.

## Architecture

Next.js 16 App Router, React Server Components by default. Request flow:

- `src/proxy.ts` — Clerk middleware. Next 16 renamed middleware to **proxy**; do not create `middleware.ts`. Protects `/dashboard(.*)`, `/watching`, `/watched`, `/favorites`, `/watchlist`; allows `/api/webhooks(.*)`; matcher also covers `/__clerk/(.*)`.
- `src/app/**/page.tsx` — Server Components read through `src/features/*` and `src/lib/*` and render feature components (`src/features/*/components`) or shared ones (`src/components/*`). DB-backed pages set `export const dynamic = "force-dynamic"`; TMDB-backed media pages set `export const revalidate = 3600`.
- `src/features/collections/actions.ts` — all mutations are Server Actions (`"use server"`), each starting with `requireCollectionManager()`, ending with `revalidatePath(...)`. Expected failures are returned as `{ error }` (throw `ExpectedError` from `src/lib/expected-error.ts` inside `returnExpected`), never thrown to the client: Next redacts thrown messages in production. Auth and unexpected errors still throw.
- `src/features/library/actions.ts` — `setCollectionFavorite` and `setCollectionWatchlist` (user-gated via `requireCurrentUser()`, **not** manager-gated; return `{ error }`).
- `src/features/library/watch/actions.ts` — watch Server Actions (same gating, typed input, return `{ error }`): `startWatching`, `editPlan`, `setEntryWatched`, `markAllWatched`, `setWatchStatus`, `stopTracking`, `undoAutoComplete`. `revalidateLibrary` refreshes `/collections`, affected detail routes, `/watching`, `/watched`, `/favorites`, `/watchlist`, `/franchises` (layout) and the discovery tag.
- Client Components (`"use client"`) exist only for interaction: `site-shell`, `ambient-light`, `app-sidebar`, `site-header`, `landing-header`, `collection-browser`, `collections-search`, `hero-stage`, `collection-catalog`, `collection-manager`, `collection-media-browser`, `franchise-manager`, `collection-toggle-button` (+ `collection-favorite-button`, `collection-watchlist-button` wrappers), `WatchProvider`, `WatchPanel`, `PlanDialog`, `StateAction`, `TickButton`, `WatchCard`, `WatchLibrary`, `collection-share-button`, `theme-toggle`, `auto-scroll-row`, `genre-multiselect`, `reveal`, `tagline-reveal`, `infinite-grid`, `poster-gallery` (landing). `src/app/layout.tsx` renders `SiteShell` (with `canManageCollections` and the `sidebar_state` cookie as `defaultSidebarOpen`) and no longer contains nav markup. The interactive components receive serialized props and call Server Actions; the shell components (`site-shell`, `app-sidebar`, `site-header`, `landing-header`) render navigation and auth chrome.

Domain code lives in `src/features/<feature>/` (each DB module imports `server-only`; components sit in `components/`):

- `collections/` — `queries.ts` read queries (`listCollections`, `getCollectionBySlug`, ...), re-exported with `discovery-queries.ts` and `landing-queries.ts` from the `@/features/collections` barrel. Public reads (and `listCollectionDiscovery`) are wrapped in `unstable_cache` with tags from `collections/cache.ts` (`collections`, `collection-discovery`, plus `franchises`); results pass through `reviveDates` because the cache JSON-serializes `Date`s. Every collection mutation must call `invalidateCollections()`; never cache per-user reads. Also `genres.ts`, `season-groups.ts`, and `actions.ts` (manager Server Actions). Components: browser, card, hero, search (+ `collections-search` hero context), shelf, catalog, continue-watching, media-browser, manager, share button, season dialog, genre filter bar/multiselect.
- `franchises/` — `queries.ts` (`listFranchises` / `getFranchiseBySlug` cached, tags `collections` + `franchises`; franchise mutations call `invalidateFranchises()`; uncached `listFranchisesForManager`), `actions.ts` (manager Server Actions), components `franchise-card`, `franchise-manager`.
- `library/` — per-user state: `actions.ts` (favorite, watchlist), `watch/` (`rules` pure logic, `db` shared reads + `tick()`, `queries`: `getCollectionWatch` / `listWatchLibrary` / `withWatchStatuses`, `actions`, `components`: `WatchProvider`, `WatchPanel`, `PlanDialog`, `StateAction`, `TickButton`, `WatchCard`, `WatchLibrary`), `revalidate.ts` (`revalidateLibrary`), `favorites/queries.ts`, `watchlist/queries.ts`, components `collection-toggle-button`, `collection-favorite-button`, `collection-watchlist-button`.
- `media/components/` — `media-card`, `media-detail` (`MediaDetailView`).
- `landing/components/` — `font`, `poster-wall`, `infinite-grid`, `poster-gallery`, `reveal`, `tagline-reveal`, `landing-header`.

Shared layers under `src/lib/` (each DB/auth/TMDB module imports `server-only`):

- `prisma.ts` — `getPrismaClient()`, the single lazily-created `PrismaClient` with the `PrismaPg` adapter (`@prisma/adapter-pg`) on Neon's pooled endpoint, memoized on `globalThis` for dev hot-reload. Call it; never construct a client elsewhere.
- `auth/` — `upsertClerkUser` (idempotent, resolves clerkId/email collisions in a transaction), `syncCurrentUser` (lazy sync from `currentUser()`), `collection-manager` (`requireCollectionManager` / `isCollectionManager`), `current-user` (`getCurrentUser` / `requireCurrentUser` — the signed-in `User` row, lazily synced).
- `form-data.ts` — shared `text` / `slugify` / `parseStringArray` helpers for Server Actions ("use server" files may only export async functions).
- `tmdb/` — `service.ts` (fetch wrapper: 8s timeout, one retry on network error, `revalidate: 3600`), `images.ts` (`tmdbImage(path, size)` → full URL or `null`), `types.ts`.

Shared components in `src/components/`: `ui/` primitives plus app chrome (`site-shell`, `app-sidebar`, `site-header`, `site-nav`, `theme-toggle`, `auto-scroll-row`), `ambient-light` (app-wide background light), `hero-artwork`, `cover-image` (card covers + `imagePriorityFor`), `form-field`, `notice-page` and `page-skeletons` (server-rendered skeletons used by route `loading.tsx` files).

`src/app/api/webhooks/clerk/route.ts` verifies the Clerk webhook and upserts/deletes the local `User`. Auth state is therefore synced two ways: eagerly by webhook, lazily by `syncCurrentUser()` on the dashboard.

## Data model

Defined in `prisma/schema.prisma`; migrations in `prisma/migrations/`. Prisma 7 style — the schema has **no `datasource url`**; the connection string is supplied by `prisma7.config.ts` (CLI) and `@prisma/adapter-pg` on Neon's pooled endpoint (runtime). Generated client output is `src/generated/prisma` (gitignored, never edit).

- `User` — `clerkId` and `email` both unique; maps Clerk identity to a local row.
- `MediaItem` — cached TMDB metadata keyed by `@@unique([tmdbId, mediaType])`; `mediaType` enum `MOVIE | TV`.
- `Collection` / `CollectionMedia` — join carries `displayOrder`; reordering rewrites the whole set in one `$transaction`.
- `Franchise` / `FranchiseCollection` — top-level grouping of collections only; many-to-many join carries `displayOrder`; cascade deletes join rows only. Managed at `/dashboard/franchises` via `src/features/franchises/actions.ts`.
- `UserCollectionStatus` — per-user In Progress/Completed state (`status` enum `WATCHING | WATCHED`) and plan `scope` (`WatchScope ALL | RECOMMENDED | CUSTOM`, default `ALL`) for a whole `Collection` (composite PK, cascade on both FKs). Written by `src/features/library/watch/` (`actions.ts`; `tick()` in `db.ts` on auto-complete). Status is collection-level, not per `MediaItem`.
- `UserCollectionWatchlist` — per-user watchlist for a whole `Collection` (composite PK, cascade on both FKs), independent of status and favorites. Written by `setCollectionWatchlist`; read by `src/features/library/watchlist/queries.ts`; listed at `/watchlist`.
- `UserMediaProgress` — global per-user ticks keyed `(userId, mediaItemId, seasonNumber)`; `seasonNumber = -1` is the whole title, `>= 0` one TV season (`0` = Specials). Shared across collections; stored per season, never per season-group id. `UserCollectionPlanItem` — per-user `CUSTOM` plan rows keyed `(userId, collectionId, mediaItemId, seasonNumber)`, cascading with `CollectionMedia`.
- `20261215120000_drop_status_track_progress` is **not yet applied** to Neon. Follow the release order in `AGENTS.md` §4 before deploying or running `migrate deploy`.

## Environment

`.env` is gitignored. Server-only: `DATABASE_URL`, `DATABASE_URL_POOLED`, `CLERK_SECRET_KEY`, `TMDB_API_Read_Access_Token` (preferred) / `TMDB_API_Key` (fallback), `COLLECTION_MANAGER_CLERK_ID` (Clerk user id allowed to mutate collections). Public: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL`, `NEXT_PUBLIC_SENTRY_DSN`.

## Gotchas

- `/collections` is the home page. `/` is a marketing landing page for signed-out visitors only: `src/proxy.ts` redirects signed-in requests for `/` to `/collections`. New "go home" links, redirects, and nav defaults must target `/collections` — including `NEXT_PUBLIC_CLERK_SIGN_{IN,UP}_FALLBACK_REDIRECT_URL` in `.env` (gitignored; set it in the deployment env too).
- `watch/rules.ts` and `collections/home-rules.ts` must stay runnable by Node type stripping: no imports, `enum`, `namespace` or parameter properties; type exports via `export type`. `rules.test.ts` imports `./rules.ts`, hence `allowImportingTsExtensions` in `tsconfig.json`.
- Mark-watched writes go through `tick()` in `watch/db.ts`, otherwise auto-complete is skipped.
- `LayoutProps<"/">` and route-typed helpers come from Next 16's generated types — check `node_modules/next/dist/docs/` before using unfamiliar APIs.
- Errors: unhandled errors go to Sentry automatically (`src/instrumentation*.ts`, `sentry.*.config.ts`, `next.config.ts` wraps with `withSentryConfig`). Report unexpected caught errors via `Sentry.captureException(error)`; handle expected validation failures locally.
- Styling: Tailwind v4 via `@tailwindcss/postcss`, custom "DOOM 64" OKLCH palette in `src/app/globals.css`, dark mode via a `.dark` class toggled by `theme-toggle`. shadcn config is `style: base-nova` in `components.json`; primitives live in `src/components/ui` (Base UI-based).
- Biome is the only linter/formatter; `lint` and `typecheck` are separate.
- Fonts: `src/app/layout.tsx` loads no web fonts; only the `/` landing page (and `LandingHeader`) loads Geist (plus Geist Mono for numerals) via `src/features/landing/components/font.ts`. `--font-sans` names `"Oxanium"`, which is not loaded, so text uses the system `sans-serif` fallback. Adding a font loader changes the UI.
- Functions are pinned to `cle1` in `vercel.json` to sit next to Neon `us-east-2`; change both together.
