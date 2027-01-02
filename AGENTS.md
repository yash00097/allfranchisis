<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AllFranchisis — Project Roadmap & Architecture Guide

> Read this file before making any change. It is the source of truth for architecture, current phase, and agent rules.

## 1. Project Overview

**AllFranchisis** is a centralized platform for exploring movies, TV series, and related media that belong to the same fictional universe or franchise.

Purpose: let users navigate interconnected franchises and their individual media entries in one place. A franchise may contain movies, TV series (with seasons and episodes), spin-offs, and related works.

Long-term goals:
- Catalog media hierarchically: universe → franchise → series → season → episode.
- Model relationships between media (sequels, prequels, spin-offs, adaptations, crossovers).
- Independent ratings and reviews at **multiple levels**: individual episode, movie, TV series, and whole franchise.
- Search, filtering, and discovery across all entity types.
- User collections and watchlists.

## 2. Technology Stack

**Record actual installed versions — do not guess.** Verify with `npm ls <pkg>` or by reading `package.json` / `package-lock.json`. Values below reflect the versions declared in `package.json` at setup time; re-verify after any install.

| Concern | Choice | Version (package.json) |
|---|---|---|
| Framework | Next.js (App Router) | `16.3.8` |
| UI runtime | React / React DOM | `19.2.8` |
| Language | TypeScript (strict) | `^5` |
| Runtime | Node.js LTS | `24.18.0` |
| Package manager | npm | `11.16.0` |
| Styling | Tailwind CSS (v4) | `^4` (via `@tailwindcss/postcss ^4`) |
| Component primitives | shadcn + Base UI | `shadcn ^4.21.1`, `@base-ui/react ^1.8.0` |
| Motion | `motion` (hero poster drag inertia) | `^14.14.0` |
| ORM | Prisma CLI | `^7.10.0` |
| ORM client | `@prisma/client` | `^7.10.0` |
| DB driver | `@prisma/adapter-pg` + `pg` (Neon pooled endpoint) | `^7.10.0`, `^8.23.1` |
| Database | PostgreSQL (hosted on Neon) | serverless Postgres |
| Linter/Formatter | **Biome** (not ESLint/Prettier) | `2.4.2` |
| Auth | Clerk (`@clerk/nextjs`, `@clerk/ui`) | `^7.9.10`, `^1.38.1` |
| Error monitoring | Sentry (`@sentry/nextjs`) | `^11.4.0` |
| External media data | TMDB REST API (server-only) | n/a |

Notes / deviations from the original brief:
- **Linting uses Biome, not ESLint.** `npm run lint` runs `biome check`; formatting runs `biome format --write`. Do not reintroduce ESLint.
- Node target in `tsconfig.json` is `ES2017` with `lib: dom, esnext`; `moduleResolution: bundler`.
- TypeScript is `strict: true`. `any` is disallowed unless explicitly justified in a comment.

## 3. Project Architecture

Intended separation of concerns:

```
src/
  app/            # Next.js App Router: routes, layouts, pages (Server Components by default)
    api/webhooks/clerk/  # Clerk webhook route handler
  features/       # Domain code; app/ routes import from here
    collections/  # Queries (incl. landing-queries.ts), cache.ts (unstable_cache tags + invalidation), genres, season-groups,
                  # actions.ts (manager Server Actions), components/
    franchises/   # queries.ts (cached, tags collections + franchises), actions.ts (manager Server Actions), components/
    library/      # Per-user state: actions.ts (favorite/watchlist Server Actions), favorites/ + watchlist/ queries, revalidate.ts, components/
      watch/      # Status, plan, ticks: rules.ts (pure, tested), db.ts, queries.ts, actions.ts, components/
    media/        # components/ (media-card, media-detail)
    landing/      # components/ for the `/` marketing page + landing-header
  components/     # Shared: app chrome (site-shell, app-sidebar, site-header, site-nav, theme-toggle, auto-scroll-row), cover-image, form-field
    ui/           # shadcn/Base UI primitives (button, card, dialog, table, ...)
  hooks/          # Reusable client hooks (e.g. use-mobile.ts)
  lib/            # Shared infrastructure
    prisma.ts     # Shared PrismaClient (pg adapter, Neon pooler) via getPrismaClient()
    auth/         # Clerk → User sync, collection-manager gating
    tmdb/         # Server-only TMDB service, image helpers, types
    form-data.ts / move-item.ts / site.ts / utils.ts
  test/           # `npm test` setup: register.mjs resolves "@/" and swaps Next, Clerk, TMDB and Prisma for the recorders in stubs.ts
  generated/
    prisma/       # Generated Prisma Client (gitignored — never edit by hand)
  proxy.ts        # Clerk middleware (Next 16: proxy.ts, NOT middleware.ts)
  instrumentation.ts / instrumentation-client.ts / sentry.*.config.ts
prisma/
  schema.prisma   # Single source of truth for the DB schema
  migrations/     # Committed migration history
prisma7.config.ts # Prisma 7 config: schema path, migrations path, datasource url
```

Layer boundaries:
- **Features** (`features/<name>/`) — a feature's queries, Server Actions, and `components/` live together. `app/` keeps only routes. Code used across features stays in `components/`, `lib/`, `hooks/`.
- **UI** (`app/`, `components/`, `features/*/components/`) — presentation only. Server Components by default; `"use client"` only when interactivity requires it.
- **Server-side logic** — data fetching, mutations, validation. Runs on the server (Server Components, Route Handlers, Server Actions). Never expose `DATABASE_URL` or Prisma to the browser.
- **Database access** (`lib/`) — a single shared Prisma Client exposed by `lib/prisma.ts` as `getPrismaClient()`, memoized on `globalThis` for dev hot-reload and wired to Neon's pooled endpoint through `@prisma/adapter-pg`. Never construct another client; every DB module imports `server-only`.
- **External data** (`lib/tmdb/`) — server-only TMDB access (details, search, seasons, image URLs). All TMDB modules import `server-only`.
- **Shared types** — colocate with the module that owns them; promote to a shared location only when reused across layers. Prefer Prisma-generated types.

Path aliases: `@/*` → `./src/*` (see `tsconfig.json`).

## 4. Database Architecture

The database layer currently contains the Phase 2 foundation, the Phase 3–4 catalog entities, the Phase 5 `Franchise` grouping, and Phase 8 per-user collection watch status, favorites, and watchlist. Do not add entities from later phases without explicit authorization.

Implemented database surface:
- PostgreSQL is configured through Prisma 7 and `prisma7.config.ts`. The schema declares no `datasource url`; the CLI reads it from `prisma7.config.ts` and the runtime supplies it to the `@prisma/adapter-pg` adapter.
- Migrations: `20261002123421_init` (`User`), `20261002162635_add_clerk_identity` (Clerk linkage), `20261003170000_add_collections_media` (`Collection`, `MediaItem`, `CollectionMedia`, `MediaType` enum), `20261010120000_add_collection_genres` (`Collection.genres`), `20261013120000_add_user_collection_status` (`WatchStatus` enum, `UserCollectionStatus`), `20261022120000_add_user_collection_favorite` (`UserCollectionFavorite`; applied to Neon on October 25, 2026), `20261117104930_add_media_season_separation` (collection-scoped TV season groups), `20261119120000_add_franchises` (`Franchise`, `FranchiseCollection`), `20261120120000_add_user_collection_watchlist` (`UserCollectionWatchlist`), `20261128120000_add_collection_media_recommended` (`CollectionMedia.isRecommended Boolean @default(false)`), `20261201120000_add_watch_progress` (`WatchScope` enum, `UserCollectionStatus.scope`, `UserMediaProgress`, `UserCollectionPlanItem`), `20261201130000_add_status_track_progress`. These 12 are applied to Neon (verified 2026-12-15 with `npx prisma migrate status`).
- `20261215120000_drop_status_track_progress` is **not yet applied**. It drops `UserCollectionStatus.trackProgress`; afterwards the previous code cannot run, because it selects `trackProgress`. Release order below. `DATABASE_URL` is production, so steps 2 and 4 need the owner's approval. Take a Neon branch as a restore point, run step 1, then run steps 2 to 4 back to back: re-running the backfill `INSERT` (step 4 repeats it) re-ticks titles unticked in between.
  1. Re-count the rows the backfill will touch, in the Neon SQL editor or `psql` (`prisma db execute` prints no rows). Expect `status_rows` = 14 (counted 2026-12-15, `docs/designs/watch-refactor.md`); on any other number, stop and find out why.
     ```sql
     SELECT count(DISTINCT (s."userId", s."collectionId")) AS status_rows, count(cm."mediaItemId") AS candidate_ticks
     FROM "UserCollectionStatus" s
     LEFT JOIN "CollectionMedia" cm ON cm."collectionId" = s."collectionId"
     WHERE s."status" = 'WATCHED' AND s."trackProgress" = false AND s."scope" = 'ALL'
       AND s."updatedAt" < TIMESTAMP '2026-12-16 00:00:00';
     ```
  2. `npx prisma db execute --file prisma/backfill-track-progress.sql`
  3. Deploy the code.
  4. Run `npx prisma migrate deploy` right after.
- Backfill side effect: collections completed before progress tracking (scope `ALL`) get every title ticked, and ticks are global, so those titles also read as watched in the user's other collections.
- Models: `User` (UUID id, unique `clerkId` and `email`, name, createdAt), `Collection` (unique `slug`, name, description, `genres String[]` drawn from the fixed TMDB genre list in `src/features/collections/genres.ts`, optional cover/backdrop URLs), `MediaItem` (cached TMDB metadata, `@@unique([tmdbId, mediaType])`, enum `MediaType { MOVIE, TV }`), `CollectionMedia` (composite-PK join carrying `displayOrder`), `CollectionMediaSeasonGroup` (collection/media-scoped contiguous season group carrying global `displayOrder`), `CollectionMediaSeason` (season membership keyed by group and season number), `UserCollectionStatus` (per-user status for a whole `Collection`, composite PK `(userId, collectionId)`, `status WatchStatus { WATCHING | WATCHED }`, both FKs cascade — explicitly **not** per `MediaItem`).
- `Franchise` (unique `slug`, name, description, optional cover/backdrop URLs) is the top-level grouping and contains **only collections** through `FranchiseCollection` (composite PK `(franchiseId, collectionId)`, `displayOrder`, `addedAt`, both FKs cascade). Many-to-many: one collection may sit in several franchises. Deleting a franchise removes join rows only; collections are kept. Reads are in `src/features/franchises/queries.ts`; mutations are manager-gated Server Actions in `src/features/franchises/actions.ts` that return `{ error?: string }` for expected failures.
- Generated Prisma Client code lives under `src/generated/prisma` and must never be edited by hand.
- `UserCollectionFavorite` stores collection favorites independently of watch status: composite PK `(userId, collectionId)`, `createdAt`, cascading User/Collection FKs, indexes `(userId, createdAt)` and `collectionId`. Relations are `User.collectionFavorites` and `Collection.userFavorites`.
- `UserCollectionWatchlist` stores per-user watchlist collections independently of status and favorites: composite PK `(userId, collectionId)`, `createdAt`, cascading User/Collection FKs, indexes `(userId, createdAt)` and `collectionId`; relations `User.collectionWatchlist`, `Collection.userWatchlist`. Reads in `src/features/library/watchlist/queries.ts` (`getCollectionWatchlisted`, `listUserWatchlistCollections`); `setCollectionWatchlist` in `src/features/library/actions.ts` (user-gated, idempotent, returns `{ error }`) revalidates the detail route and `/watchlist`. Status changes and manager mutations also revalidate `/watchlist`.
- Watch tracking (Phase 8) lives in `src/features/library/watch/`. `UserCollectionStatus` holds `status` and plan `scope` (`WatchScope { ALL | RECOMMENDED | CUSTOM }`, default `ALL`). `UserMediaProgress` holds **global per-user ticks** (composite PK `(userId, mediaItemId, seasonNumber)`, `watchedAt`, cascading User/MediaItem FKs, index `mediaItemId`); `seasonNumber = -1` is the whole title, `>= 0` one TV season (`0` = Specials), never a season-group id, so re-splitting a show keeps progress. `UserCollectionPlanItem` holds the `CUSTOM` plan (composite PK `(userId, collectionId, mediaItemId, seasonNumber)`, cascading User FK and `CollectionMedia(collectionId, mediaItemId)` FK, so a removed title leaves every plan).
  - `rules.ts` (pure, no imports): statuses, scopes, labels, `buildEntries` (watch-order entries; `entry.key` is their only identifier), progress math, `buildWatchView`, input guards. Tested by `rules.test.ts`.
  - `db.ts` (`server-only`): shared selects and reads, and `tick()`. Every mark-watched write goes through `tick()`: it inserts the missing rows, then completes every In Progress collection of the user that is now fully watched (never on 0 / 0).
  - `queries.ts` (`server-only`): `getCollectionWatch` (collection page view model), `listWatchLibrary` (`/watching`, `/watched`), `withWatchStatuses` (adds card badges to a list of collections; `null` when signed out). Per-user reads are never cached.
  - `actions.ts`: user-gated (`requireCurrentUser()`) Server Actions with typed input that return `{ error }`, report unexpected errors to Sentry and call `revalidateLibrary`. `startWatching` sets `WATCHING`, scope and plan, and completes at once if the plan is already fully ticked. `editPlan` changes scope and plan rows on an existing status row; an In Progress collection whose new plan is already fully ticked moves to Completed (a Completed one stays Completed). `setEntryWatched` ticks or unticks one entry; an untick reopens only the collection it was made in, and only for an in-plan entry. `markAllWatched` ticks every in-plan entry, starting tracking first if needed. `setWatchStatus` backs `Continue watching` (`WATCHING`) and `Mark completed` (`WATCHED`, refused unless every in-plan title is ticked). `stopTracking` deletes status and plan rows and keeps ticks. `undoAutoComplete` deletes exactly the rows a tick added and returns the collections it completed to `WATCHING`. After `markAllWatched` it also gets `previousStatus` and restores the origin collection: none deletes its status row, `WATCHED` stays Completed.
  - A collection enters Completed only with every in-plan title ticked. It stays Completed if titles are later added to it or to its plan, or are unticked from another collection.
- Favorite reads in `src/features/library/favorites/queries.ts` are server-only: single membership and newest-first library reads with media counts. `setCollectionFavorite` in `src/features/library/actions.ts` authenticates through `requireCurrentUser()`, resolves a slug, accepts exactly `"true"`/`"false"`, and uses idempotent create/delete writes scoped to the current user. Favorite and watch actions refresh through `revalidateLibrary` (`src/features/library/revalidate.ts`): the `collection-discovery` tag (expired immediately), `/collections`, collection detail, `/watching`, `/watched`, `/favorites`, `/watchlist` and `/franchises` (layout), so they also refresh `/watchlist`; manager mutations also refresh `/watchlist`. `setCollectionWatchlist` refreshes only the detail route and `/watchlist`.

Core concepts:
- **Users**.
- **Franchises** — top-level groupings.
- **Movies** — standalone film entries.
- **TV series** — with nested **seasons** and **episodes**.
- **Media relationships** — directed/typed links between entries (sequel, prequel, spin-off, adaptation, crossover, same-continuity).
- **Ratings & reviews** — must support **multiple levels independently**: an individual episode, a movie, a whole TV series, and an entire franchise. Design the rating target polymorphically (e.g. a target type + target id) so any entity level can be rated without schema churn.

Design principles for Phase 2:
- Model hierarchy explicitly (parent/child) rather than overloading one table.
- Use enums for media type, relationship type, and rating target level.
- Keep rating aggregation derivable (histogram / averages) — do not store stale counters without a refresh strategy.

## 5. Development Roadmap

- **Phase 1 — Foundation (complete):** Next.js + TypeScript + Tailwind v4 + Prisma 7 foundation.
- **Phase 2 — Database architecture and Prisma schema design (complete):** PostgreSQL datasource, Prisma schema, generated client, and initial `User` migration are in place.
- **Phase 3 — Authentication and user profiles (complete):** Clerk auth (`src/proxy.ts` middleware), webhook + lazy user sync into `User`, manager-gated `/dashboard`, sign-in/sign-up routes, Sentry wiring.
- **Phase 4 — Franchise and media catalog (partial):** TMDB-backed `MediaItem` cache, media detail pages at `/media/[mediaType]/[tmdbId]`, editor-curated `Collection`/`CollectionMedia` and collection-scoped TV season separation surfaced at `/collections` and `/dashboard/collections`. Franchise grouping now lives in Phase 5.
- **Phase 5:** Media relationships and franchise hierarchy — partial. `Franchise` groups collections (many-to-many, manager-ordered) at `/franchises`, `/franchises/[slug]`, managed at `/dashboard/franchises`. No universe level and no media relationship model (sequel/prequel/spin-off) yet.
- **Phase 6:** Individual ratings and reviews — not started. Ratings shown in the UI are read-through TMDB scores, not stored user ratings.
- **Phase 7:** Search, filtering, and discovery — not started as a route. Only client-side filtering exists (`CollectionBrowser` filters by name, `CollectionMediaBrowser` filters by type/animated/recommended and sorts by order/release/rating).
- **Phase 8:** User collections, watchlists, and reading lists — partial. Implemented over editor-owned collections: per-user watchlist (`/watchlist`), independent favorites (`/favorites`), and watch tracking (`/watching`, `/watched`: In Progress/Completed status, plan scope, global per-title/season ticks, Next up, auto-complete with Undo). Per-user collections and reading lists do not exist. `Collection`/`CollectionMedia` is still a single editor-owned curated list, not per-user data.
- **Phase 9:** Admin tools and content management — early slice only. `/dashboard/collections` + `CollectionManager` cover collection CRUD, TMDB ingestion, and ordering for one hardcoded owner (`COLLECTION_MANAGER_CLERK_ID`). No general roles, moderation, or audit tooling.
- **Phase 10:** Performance optimization, security, testing, and deployment — partial. Sentry is wired (client web vitals via default `browserTracingIntegration`, 10% sample). Functions run in `cle1` (`vercel.json`) next to Neon `us-east-2`. Public collection reads (`listCollections`, `listCollectionGenres`, `getCollectionBySlug`: 1 h; `listCollectionDiscovery`: 5 min) are cached server-side with `unstable_cache` in `src/features/collections/`, tagged `collections` / `collection-discovery`; every manager mutation calls `invalidateCollections()`, and favorite and watch actions expire `collection-discovery` via `revalidateTag(tag, { expire: 0 })`. Never cache per-user reads. Sidebar, mobile-logo and collection-card links use `prefetch`; `experimental.staleTimes.dynamic = 30` reuses dynamic pages client-side for 30 s. Images: TMDB backdrops `w1280` + `srcSet`, posters/covers `srcSet`/`sizes`, below-fold `loading="lazy"`, `fetchPriority="high"` on hero images: the `/collections` spotlight backdrop, and the first card of grids that have no hero (`imagePriorityFor` in `src/components/cover-image.tsx`; `CollectionGrid` `priority`). `/collections` shelves are eager for the first 4 covers, and the catalog is lazy. TMDB reads are cached 1 hour. Route-level `loading.tsx` skeletons (shared `src/components/page-skeletons.tsx`: `ListPageSkeleton`, `CollectionsPageSkeleton`, `HeroPageSkeleton`) cover `/collections`, `/collections/[slug]`, both media routes, `/franchises`, `/franchises/[slug]` and the four library pages; `/`, `/dashboard/*` and auth routes have none. `getCollectionBySlug` and `getCurrentUser` are wrapped in React `cache()` (per-request dedupe); the nested media route reads only `{ slug, name }` via `getCollectionSummaryBySlug`. `listCollections` selects only the fields search and `CollectionCard` need, because `/collections` ships it whole as `searchPool`; cursor pagination is deferred until server-side search (Phase 7) exists. Bulk reorders are single SQL statements: `writeDisplayOrder` in `src/features/collections/actions.ts` (`UPDATE ... FROM unnest(...)`, at most one statement per table) for `reorderCollectionMedia` / `saveSeasonSeparation` (groups and seasons via `createMany` with pre-generated UUIDs), and `FranchiseCollection` reorder/remove-renumber (`unnest` / `ROW_NUMBER()`). Search inputs filter in memory and TMDB search fires on submit, so no debounce exists. Static assets and compression are left to Vercel's CDN and Next.js `compress` (default on). Verified on production November 26, 2026: `_next/static` chunks return `br`/`gzip`, `max-age=31536000, immutable`, `x-vercel-cache: HIT`; `public/` files are CDN-served with `max-age=0, must-revalidate`. Benchmark plan and results: `docs/superpowers/plans/2026-11-18-site-performance.md`, `docs/perf/2026-11-site-performance-results.md`. `npm test` covers the pure rules and the Server Actions on stubs. There is no CI config and no rate limiting.

## 6. Coding Standards

- TypeScript strict mode; strong typing. Avoid `any` unless explicitly justified.
- Reusable, modular components. No premature abstractions.
- Server Components by default; Client Components only for interactivity.
- Database access server-side only. Never import Prisma into client code.
- Secure env handling: secrets stay server-side; never prefix with `NEXT_PUBLIC_` unless intentionally public.
- Error handling: Sentry captures unhandled client, server, edge, request, and render errors. Report unexpected errors caught by application code with `Sentry.captureException(error)` before returning a fallback response; handle expected validation and user-facing failures locally without reporting them as incidents.
- Consistent naming/formatting (Biome enforces this — run before committing).
- Validate inputs at system boundaries; handle errors explicitly.
- Follow current Next.js (App Router) and Prisma 7 best practices.
- Inspect installed docs in `node_modules/next/dist/docs/` before using unfamiliar APIs.

## 7. AI Agent Instructions

- **Read this file before making project changes.**
- **Check `graphify-out/graph.json` and `graphify-out/GRAPH_REPORT.md` before broad repository exploration.** Use graphify queries and traversal results to identify relevant files and relationships, reducing token usage; run or update graphify when the graph is missing or stale.
- **`/collections` is the home page; `/` is a landing page.** Never point a new "home" link, redirect, or default route at `/`. See §11.
- **Respect the current phase.** Phases 3–4 are complete/partial as described in §5 and §8. Do not implement features from later phases without explicit authorization.
- **Update this file** when a session changes the architecture, dependencies, scripts, env vars, models, migrations, release steps, or a phase's completion state, or adds or removes a route (§11 table). Leave component behavior, styling, copy, and animation details in the code: do not add them here. If your change makes existing text here wrong, correct or delete that text. For any other change, do not edit this file, and say so. Stale phase/status text is a bug: fix §5 and §8 in the same session that makes them stale.
- **Do not silently replace selected technologies.** Confirm before swapping anything in §2.
- **Verify compatibility** (versions, peer deps) before upgrading dependencies.
- Avoid unnecessary abstractions, dependencies, and code.
- **Never overwrite existing work without inspecting it first.**
- Preserve the auto-managed `nextjs-agent-rules` block above — `next dev` rewrites it.

### Branch and Submission Rules

- Work directly on the currently checked-out `main` branch.
- Do not create, switch to, or request another branch for task work.
- Do not commit changes after submitting the task. Leave the working tree changes available for the user to review and commit.
- Do not reset, stash, or discard existing user changes. Inspect and work around them.
- Before submission, run the narrowest relevant validation and report its result; do not create a commit as part of validation.

## 8. Current Project Status

**Phases 1–3 are complete. Phase 5 is partial: franchises group collections; media relationships do not exist. Phase 4 is partial: TMDB-backed catalog browsing and editor-curated collections exist; user-owned collections do not. Phase 8 is partial: per-user watch tracking, favorites and watchlist over collections are implemented (release steps for the watch refactor: §4); per-user collections and reading lists do not exist.**

Completed:
- [x] Next.js 16 App Router scaffold with TypeScript (strict), Tailwind v4, `@/*` alias.
- [x] Biome configured for lint + format (`lint` / `format` scripts).
- [x] shadcn / Base UI component primitives added under `src/components/ui`.
- [x] Prisma 7 installed with `prisma7.config.ts` (schema, migrations path, datasource url from env).
- [x] Migrations `20261002123421_init`, `20261002162635_add_clerk_identity`, `20261003170000_add_collections_media`, `20261010120000_add_collection_genres`, `20261013120000_add_user_collection_status` applied to the schema.
- [x] Favorites schema and additive migration `20261022120000_add_user_collection_favorite` added, generated, and applied to the configured Neon database on October 25, 2026.
- [x] `.gitignore` excludes `.env*` and `/src/generated/prisma`.
- [x] Shared Prisma Client singleton in `src/lib/prisma.ts` (`@prisma/adapter-pg`, Neon pooler).
- [x] npm scripts for `typecheck` plus Prisma commands (`db:generate`, `db:validate`, `db:migrate`).
- [x] Phase 3 auth: Clerk middleware (`src/proxy.ts`), sign-in/sign-up routes, Clerk webhook syncing `User`, `syncCurrentUser()` lazy sync, `COLLECTION_MANAGER_CLERK_ID`-gated dashboard actions.
- [x] Sentry instrumentation (`src/instrumentation*.ts`, `src/sentry.*.config.ts`, `withSentryConfig`).
- [x] Phase 4 partial: TMDB service layer, `MediaItem` cache, media detail pages, collections browse + manager UI with drag reorder, and URL-driven genre filtering on `/collections`.
- [x] Phase 4 partial: collection-scoped TV season groups with derived contiguous labels, public group display, independent global group ordering, and explicit TMDB refresh that adds each new season to the group holding the season before it (Specials join the earliest season).
- [x] Phase 8 partial: watch tracking for whole collections (`src/features/library/watch/`): `WatchPanel` on collection detail, plan dialog (`All titles` / `Recommended only` / `Choose titles`), poster ticks, auto-complete with Undo, status badges on `/collections`, and `WatchCard` grids on `/watching` + `/watched`.
- [x] Phase 8 partial: independent collection favorites, user-gated `setCollectionFavorite`, reusable accessible heart on collection detail (none on cards), protected `/favorites` with watch-status badges and newest-first order, and signed-in Favorites navigation. Favorite state comes from server revalidation; no optimistic state or extra client fetch.
- [x] Phase 8 partial: per-user collection watchlist — `UserCollectionWatchlist` + migration `20261120120000_add_user_collection_watchlist` user-gated `setCollectionWatchlist`, `/watchlist` page, Watchlist sidebar item (first under Your library), `CollectionWatchlistButton` on collection detail via shared `CollectionToggleButton`. No watchlist control on cards.
- [x] Phase 4 partial: manager-curated per-title recommendations — `CollectionMedia.isRecommended` + migration `20261128120000_add_collection_media_recommended`, manager-gated `setMediaRecommended`, `Recommended` filter and badge on collection detail, `Recommend`/`Recommended` toggle in the manager workspace.
- [x] Phase 5 partial: `Franchise` + `FranchiseCollection` schema and migration `20261119120000_add_franchises` public `/franchises` + `/franchises/[slug]`, Franchises sidebar item, manager CRUD + ordering at `/dashboard/franchises`.

Open items:
- `npm run lint` reports 8 existing violations in shared UI primitives (`field`, `input-group`, `scroll-area`, `sidebar`, `slider`); add none.
- Environment update (October 25, 2026): `.env` contains `DATABASE_URL`, but neither `TMDB_API_Read_Access_Token` nor `TMDB_API_Key` is set.
- [x] Migration state verified 2026-12-15 with `npx prisma migrate status`: every migration up to `20261201130000_add_status_track_progress` is applied to Neon (§4).
- [x] Favorites migration applied with approval on October 25, 2026. Database persistence, account isolation, cascades, and signed-in browser interactions still need application-level verification.
- [ ] `npm test` covers the pure rules, and the manager, library and watch Server Actions against recorded stubs (no database, no UI). Other validation is `npm run typecheck`, `npm run lint`, `npm run build` (see §9).
- [ ] Signed-in watch tracking UI is not yet verified in a browser.
- [ ] TMDB credentials (`TMDB_API_Read_Access_Token` or `TMDB_API_Key`) must be present in `.env`; the service throws without them.

**Current phase:** Phase 4 (partial) — catalog and collections; Phase 5 (partial) — franchises over collections; Phase 8 (partial) — per-user collection watch status, favorites, watchlist, and watch progress. Next: Phase 5 media relationships, then Phase 6.

Page-by-page UI inventory: see §11.

## 9. Validation & Testing

Run these checks before claiming work is verified. Do not fabricate results; clearly separate checks that passed from those needing Neon credentials.

| Check | Command | Requires Neon? |
|---|---|---|
| Next.js builds/starts | `npm run dev` / `npm run build` | No |
| Type check | `npm run typecheck` (`tsc --noEmit`) | No |
| Rules and Server Action tests | `npm test` (`node --test`, stubs from `src/test/`) | No |
| Lint/format | `npm run lint` (`biome check`) | No |
| Prisma schema valid | `npm run db:validate` (`prisma validate`) | No |
| Prisma Client generated | `npm run db:generate` (`prisma generate`) | No |
| Env wiring | `DATABASE_URL` referenced in `prisma7.config.ts` | Yes |
| Live DB / migrations applied | `npx prisma migrate status` / `npx prisma migrate deploy` | **Yes** |

Live database connectivity needs `DATABASE_URL`, which points at production.

## 10. Command Reference

```bash
npm install                      # install deps
npm run typecheck                # tsc --noEmit
npm test                         # node --test: pure rules + Server Actions on stubs (src/test/)
npm run lint                     # biome check
npm run format                   # biome format --write
npm run db:generate              # prisma generate
npm run db:validate              # prisma validate
# WARNING: .env DATABASE_URL is production. db:migrate before the new code is deployed drops a column live status reads need (AGENTS.md §4).
npm run db:migrate -- --name X   # prisma migrate dev (needs DATABASE_URL)
npx prisma migrate deploy        # apply migrations in prod (needs DATABASE_URL)
npx prisma migrate status        # check applied migrations (needs DATABASE_URL)
npx prisma studio                # browse DB
npm run dev                      # start dev server
npm run build && npm start       # production build + serve
```

## 11. Page & UI Map

Every route is a Server Component. Client Components exist only where noted.

**Routing rule — `/collections` is the app's home page.** `/` is a marketing landing page only and is not the default destination. Any "go home" link, post-auth redirect, nav default, or new entry point must target `/collections`, never `/`. Currently that means: the logo/wordmark links in `AppSidebar` (`src/components/app-sidebar.tsx`) and `LandingHeader` (`src/features/landing/components/landing-header.tsx`), and `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` / `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` in `.env` (`.env` is gitignored — the same values must be set in the deployment environment, or sign-in lands on `/` in production).

| Route | File | Purpose |
|---|---|---|
| `/` | `src/app/page.tsx` | Marketing hero landing — **not** the home page |
| `/collections` | `src/app/collections/page.tsx` | **Default home** — public collection grid |
| `/collections/[slug]` | `src/app/collections/[slug]/page.tsx` | One collection + its media |
| `/collections/[slug]/media/[mediaType]/[tmdbId]` | `src/app/collections/[slug]/media/[mediaType]/[tmdbId]/page.tsx` | TMDB detail opened from a collection |
| `/dashboard` | `src/app/dashboard/page.tsx` | Authenticated profile home |
| `/dashboard/collections` | `src/app/dashboard/collections/page.tsx` | Owner-only manager workspace |
| `/watching` | `src/app/watching/page.tsx` | Signed-in user's collections marked In Progress |
| `/watched` | `src/app/watched/page.tsx` | Signed-in user's collections marked Completed |
| `/favorites` | `src/app/favorites/page.tsx` | Signed-in user's favorite collections, newest first |
| `/watchlist` | `src/app/watchlist/page.tsx` | Signed-in user's watchlist collections, newest first |
| `/franchises` | `src/app/franchises/page.tsx` | Public franchise grid |
| `/franchises/[slug]` | `src/app/franchises/[slug]/page.tsx` | One franchise + its ordered collections |
| `/dashboard/franchises` | `src/app/dashboard/franchises/page.tsx` | Owner-only franchise manager |
| `/media/[mediaType]/[tmdbId]` | `src/app/media/[mediaType]/[tmdbId]/page.tsx` | TMDB movie/TV detail |
| `/sign-in`, `/sign-up` | `src/app/sign-in|sign-up/[[...sign-in|sign-up]]/page.tsx` | Clerk catch-all routes |

Shared chrome lives in `src/components/site-shell.tsx` (`SiteShell`, `"use client"`). It branches on `usePathname()`: `/` renders `LandingHeader` (`"use client"`, a floating bar fixed near the top, logo + Collections + theme + auth, with a full-height mobile menu panel), while every other route renders the sidebar shell — `SidebarProvider` → `AppSidebar` (`collapsible="icon"`) plus a content column with the sticky `SiteHeader` (mobile only, `md:hidden`: `SidebarTrigger` + logo) above the page. The signed-in sidebar footer is Clerk's `UserButton` (`showName`, styled via `appearance.elements` to match a `lg` menu row) plus `ThemeToggle`; its popover holds Manage account and Sign out. `ClerkProvider` sets `afterSignOutUrl="/collections"`. Sidebar hover and active rows use a neutral `--sidebar-accent` step; the active row adds a 2px `--sidebar-primary` inset bar on the left. Nav items come from `src/components/site-nav.ts` (`NAV_GROUPS`): Browse (`Collections`, `Franchises`), Your library (`Watchlist`, `In Progress`, `Completed`, `Favorites`, signed-in only), Manage (`Dashboard`, manager only). Active state uses `isNavItemActive` (exact or prefix match on `pathname`). Sidebar collapsed state persists in the `sidebar_state` cookie, read server-side in `src/app/layout.tsx` and passed as `defaultSidebarOpen`. The landing page is reachable by direct URL only, and already-signed-in visitors are redirected to `/collections` by `src/proxy.ts`. The landing header overlays the page (it is not in flow); the hero is `min-h-dvh` with `pt-32` to keep its content clear of the header.

### Home (`/`)

Marketing landing page, reachable by direct URL only and only for signed-out visitors (`src/proxy.ts` redirects signed-in users to `/collections`) — the default home is `/collections`. `force-dynamic` Server Component built to the `.claude/skills/landing-page-design` rules.

- Data comes from `getLandingData()` (`src/features/collections/landing-queries.ts`, `unstable_cache` 5 min, tags `collections` + `collection-discovery`): collection/movie/TV counts for media in at least one collection, up to 28 posters by TMDB vote count, and every entry of the largest collection in `displayOrder` (with poster paths, season groups, `tmdbId`, backdrop paths and `voteCount`, which `/collections` uses as its spotlight). The cache key is `landing-data-v6`; bump it when the cached shape changes. The page also reads `listCollectionDiscovery()` and `listCollectionGenres()`. If any read throws, the error goes to Sentry and the page renders without data-driven sections.
- Sections in order: hero over `PosterWall` (live count badge, CTA, "No account needed to browse."), the featured collection's full watch order as `PosterGallery` (`WatchOrder`: auto-scrolling, draggable, infinitely looping strip with permanent title and year under each poster), four benefits as hairline rows, recently updated collections, centered `TaglineReveal`, three numbered steps, a bordered stat strip + neutral genre chips + most favorited, FAQ rows (`<details>` + FAQPage JSON-LD), a bordered final CTA panel, footer with TMDB attribution. No uppercase eyebrow labels or boxed card grids. The single CTA is "Explore collections" → `/collections`; account copy is "Browse without an account. Create an account to track your progress." Do not claim the account is free, and do not add invented stats or testimonials.
- Landing components live in `src/features/landing/components/`: `font.ts` (Geist via `next/font/google`, applied only to the landing page and `LandingHeader`; Geist Mono as `--font-landing-mono`, used through the `.landing-mono` class for numerals only), `poster-wall.tsx` (server, `aria-hidden` tilted poster columns; the `backdrop` variant drifts with CSS, the `hero` variant renders through `infinite-grid.tsx`), `poster-gallery.tsx` (client, `WatchOrder` strip: posters are real `<img crossOrigin>` elements that double as WebGL2 texture sources; one instanced-draw canvas renders each poster as a grid of squares that scatter within 16% of either edge and reassemble as they enter; per-item modular wrapping recycles one DOM node per entry, repeating the list only when it is shorter than the viewport; a rAF loop runs only while visible, eases auto-scroll to a stop on hover/drag and applies inertia on release; `touch-action: pan-y`; falls back to plain images with an edge fade when WebGL2 is unavailable or an image is not CORS-readable), `infinite-grid.tsx` (client, hero only: seamless draggable wall with momentum — pointer events write transforms through a ref, `motion` inertia on release, columns wrap modulo their measured period using 3 horizontal and N vertical copies; drag deltas are mapped into the -8deg/scale-110 frame; `touch-action: pan-y` lets the browser scroll vertically on touch; columns drift continuously (even up, odd down, 8–12 px/s) while the wall is visible, easing out during a drag/inertia; no drift or inertia under reduced motion; the hero text container is `pointer-events-none` with interactive children re-enabled), `reveal.tsx` (client, IntersectionObserver scroll reveal, once), `tagline-reveal.tsx` (client, word-by-word opacity driven by a `requestAnimationFrame`-throttled scroll listener). `count-up.tsx` (client, tweens a stat from 0 once it is in view; the final value is in an `sr-only` span). `PosterWall` takes `variant`: `hero` (right 70% on `lg`, fades in on load) or `backdrop` (full width, muted, behind the final CTA).
- Landing motion (all `transform`/`opacity`, base curve, reduced motion falls back to a fade): hero lines rise one at a time from behind their own mask (`.landing-line`); `.landing-stagger` children of a revealed `Reveal` arrive in order through `--i`; `.landing-draw` hairlines scale in (watch order rail, steps); stat counts tween with `CountUp`; FAQ answers rise on open. Where `animation-timeline: scroll()` is supported, a 2px red `.landing-progress` bar tracks page scroll and `.landing-hero-exit` fades the hero text over the first 80vh.
- Landing styles are in `src/app/globals.css` under "LANDING PAGE": `--landing-*` color tokens (exposed as `bg-landing-bg`, `text-landing-fg`, etc.), named text-style utilities (`heading-1`…`heading-6`, `title-*`, `body-*`, `button-*`, `caption-*`), the hero gradient text, and `landing-*` motion classes using `cubic-bezier(0.22, 1, 0.36, 1)`. All motion respects `prefers-reduced-motion`.
- `HomeCarousel` and the `.home-carousel*` CSS were removed. `public/franchise/1..4.png`, `public/file.svg` and `public/globe.svg` were deleted; `public/` holds only `logo.svg`.

### Collections (`/collections`)

The app's default home page and the post-sign-in/sign-up destination. Design record: `docs/memos/collections-home-rebuild.md`; plan: `docs/superpowers/plans/2026-12-23-collections-home-rebuild.md`.

Two layouts:
- **Unfiltered** (no valid `?genre=`): the spotlight hero, then everything below it inside `WatchProvider` → `SearchResultsOr`. In order: Continue watching (signed in), `GenreFilterBar`, deduplicated shelves, `CollectionCatalog`.
- **Genre-filtered** (`?genre=X`): the old compact header (kicker "Explore", h1 "Collections", lede), `GenreFilterBar`, then `CollectionBrowser` (`"use client"`) with the matching collections.

Unfiltered page parts:
- **Hero** (`CollectionsHero`, Server Component, `src/features/collections/components/collections-hero.tsx`):
  - Full width of the content column.
  - h1 "Every franchise, in the order to watch it", a mono stats line (`N collections · N movies · N series`; zero counts omitted), and `HeroSearch`.
  - The spotlight is `getLandingData().featured`, the collection with the most titles. It shows the name, `N titles · YYYY–YYYY`, `Starts with <title> (<year>)` and a `See the watch order` link. Below that, a numbered `#01…#10` poster strip built with `buildEntries`, so split shows appear per season group. Each poster links to the nested media route, and a final `See all N` tile links to the collection.
  - On touch screens the strip scrolls horizontally.
  - On `(hover: hover) and (pointer: fine)` screens it never scrolls. `.home-strip` (`globals.css`) becomes a one-row grid sized by a container query on `.home-strip-wrap`: 3, 5, 7 or 9 columns at container widths below 36rem, from 36rem, from 56rem and from 72rem. It shows the posters that fit plus the `See all` tile, and hides the rest with `display: none`.
  - Backdrop source: the TMDB `backdropPath` of the collection's most-voted title (`mostVotedBackdrop` in `home-rules.ts`; The Avengers for the MCU). `Collection.backdropUrl` is no longer read anywhere. The backdrop is the LCP image (`fetchPriority="high"`, `w1280` + `srcSet` 780/1280).
  - Backdrop swap: the section is `HeroStage` (`hero-stage.tsx`, `"use client"`), which renders the server-chosen base backdrop (the LCP image) and its scrim around the server-rendered content.
    - Each strip poster with a TMDB backdrop carries `data-backdrop` (its `w1280` URL) inside the `data-backdrop-group` list. One delegated `pointerover`/`focus` listener on the section fades the hero and the app-wide ambient light (`AmbientProvider`, mounted in `SiteShell`) to that backdrop: 500 ms opacity, none under reduced motion, shown once the image has loaded.
    - Gaps between posters keep the current backdrop. Leaving the strip, the section or focus reverts to the base.
    - Touch pointers are ignored. Hovered backdrops stay mounted, so returning to a poster is an instant cross-fade.
  - Text blocks enter with `.home-rise` (`globals.css`, "COLLECTIONS HOME": opacity + 12px rise, staggered by `--i`, none under reduced motion).
  - If `getLandingData()` throws, the error goes to Sentry and the hero renders only the h1 and search.
- **Search** (`collections-search.tsx`, `"use client"`): `CollectionsSearchProvider` holds the query. `HeroSearch` is the input (`h-12`, `max-w-xl`, placeholder `Search N collections`, no autofocus). While the trimmed query is non-empty, `SearchResultsOr` swaps everything below the hero for a `Results for "…"` grid over the full `searchPool`. At the same time `HideWhileSearching` hides the spotlight, so results start in the first viewport, and a visually hidden `role="status"` line announces `N collections found`. `WatchProvider` sits above `SearchResultsOr`, so an Undo snackbar survives both a search and the last In Progress card leaving.
- **Continue watching** (`continue-watching.tsx`, Server Component): signed in only. It shows up to 6 `WatchCard`s from uncached `listWatchLibrary(user.id, "WATCHING")` in a horizontal row, with a `See all` link to `/watching`, and is absent when nothing is in progress.
- **Shelves** (`collection-shelf.tsx`, Server Component): `Recently added & updated`, `Most favorited` and `Most watched`, built by `dedupeShelves` (`src/features/collections/home-rules.ts`, 8 per shelf).
  - A collection appears only in the first shelf that shows it, and an empty shelf is hidden.
  - `listCollectionDiscovery()` reads 12 candidates per list (cache key `collection-discovery-v2`). The landing page slices its rows back to 4.
  - The first shelf's first 4 covers load eagerly; everything else is lazy.
- **Catalog** (`collection-catalog.tsx`, `"use client"`): every collection, with `All collections` plus a count, and a `Sort collections` select: `Most titles` (default), `A–Z`, `Recently updated` (`sortCollections`). All covers are lazy.

- `GenreFilterBar` (Server Component, `src/features/collections/components/genre-filter-bar.tsx`) sits directly below the header block: a single-line horizontally scrolling row of bordered chips, one per genre in use. There is no "All" chip; the Collections navigation destination returns to the unfiltered view. Chips are `<Link>`s, so selecting one navigates to `/collections?genre=<Genre>` and re-runs the Prisma query server-side — genre filtering is URL-driven, not client state. The selected genre chip is solid `primary` (red), the rest are glass chips; all radii are 0 via the sharp-edge theme. The chip list comes from `listCollectionGenres()` (genres actually in use, in `COLLECTION_GENRES` order), not from the filtered result, so the bar survives a zero-result genre.
- The chip row is `AutoScrollRow` (`src/components/auto-scroll-row.tsx`, `"use client"`), which the Server Component fills with already-rendered `<GenreChip>` children. It hides the native scrollbar and marquees the row horizontally at `0.5px` per frame, reversing direction with a 900ms dwell at each end. It pauses while the pointer is over the row, while any chip has focus, and during a pointer drag (`pointerdown`/`pointerup`/`pointercancel`); it does nothing when `scrollWidth - clientWidth <= 1`, so a chip set that fits neither scrolls nor shows a bar. `prefers-reduced-motion: reduce` skips the animation loop AND the scrollbar-hiding classes, so reduced-motion users keep a visible, normally scrollable bar.
- Invalid or unknown `?genre=` values (including repeated params) fall back to the unfiltered page via `isCollectionGenre()`. A genre with no matches shows an `Empty` with a "Show all collections" link.
- Search filters by name in memory over **every** collection. The page always loads cached `listCollections()` as `searchPool`, whatever genre or shelves are shown. On the unfiltered page the input is `HeroSearch`. On the genre view it is `CollectionBrowser`'s own max-w-md input. Other pages using `CollectionBrowser` without `searchPool` search only their own set. There is no server-side search.
- With a genre selected, all matching collections render in a `sm:3 / lg:4` grid of `CollectionCard`; cards use 70% width on phones.
- Signed-in viewers also see per-user watch state: the page resolves the current user (`getCurrentUser()`), adds collection `WatchStatus` values with `withWatchStatuses`, and passes them through as optional `status` props. Signed-out viewers get no status.
- `CollectionCard`: a single link. It shows a fixed 2:3 cover on `bg-muted` with a hairline ring (`object-contain`, or a "No cover image" placeholder). Below it: the title, then a mono tabular meta line: `N title(s)`, plus ` · YYYY–YYYY` when the card has an `order` summary, plus a dot and an `In Progress`/`Completed` label when a `status` is present.
  - With `order`, the last line is `Starts with <title> (<year>)`, hidden when the collection has no titles.
  - Without `order`, the last line is the genres as muted ` · `-joined text, hidden when empty.
  - `order` comes from `listCollections()`: cache key `["collections","all","v2"]`, per-collection `summarizeOrder` scalars computed before caching. The first title is the lowest of `CollectionMedia.displayOrder` and season-group `displayOrder`.
  - Only `/collections` passes `order`. `/favorites`, `/watchlist`, `/franchises/[slug]` and `/` do not. Cover URLs starting with `http` are used as-is; otherwise they are treated as TMDB paths and expanded via `tmdbImage(..., "w780")`. Top-level pages share `PageHeader` + `PAGE_MAIN_CLASS` (`src/components/page-header.tsx`). Genre chips are glass; only the active chip is solid `primary`.
- Empty states use the shadcn `Empty` primitive: no collections at all (page-level) vs. a filter miss. `CollectionBrowser` takes optional `emptyTitle` / `emptyDescription` props (defaults "No collections found" / "Try a different collection name.") which `/favorites` and `/watchlist` override.

### Collection detail (`/collections/[slug]`)

`force-dynamic`. A hero band with no background image of its own, and an optional 2:3 cover (`w-40`) sitting beside: an "All collections" back link, a mono meta line (`N titles · N movies · N shows`, zero counts omitted), a 4xl → 6xl `font-heading` h1, genres as muted ` · `-joined text, the description, and one row of 48px favorite/watchlist (signed in) and share icon buttons. The hero shows no watch state. Below it a `WatchProvider` wraps `WatchPanel` and `CollectionMediaBrowser` (or a "No titles in this collection yet" panel). The page builds entries once with `buildEntries` and does no progress math. Missing slug → `notFound()`.

Hover backdrop: `CollectionMediaBrowser` sits inside `PageBackdrop` (`hero-stage.tsx`, `"use client"`, sharing `useBackdropSwap` with the home `HeroStage`).
- At rest the page has no background image.
- Hovering or keyboard-focusing a media card (any filter or sort) fades that title's TMDB `w1280` backdrop in over 500 ms, once loaded. Season groups use their show's backdrop.
- The backdrop fills the content column behind the hero and the grid while scrolling. It never extends behind the sidebar.
- Gaps between cards keep the image. Leaving the grid fades back to plain. Touch is ignored.

Signed-in viewers also see `CollectionFavoriteButton` (heart) and `CollectionWatchlistButton` (bookmark) in the hero action row; both wrap the shared `CollectionToggleButton` (`src/features/library/components/collection-toggle-button.tsx`, `"use client"`: 48px target, `aria-pressed`, pending disable/`aria-busy`, `role="alert"` errors, `useTransition` sends the opposite state, refreshed props supply displayed state). `CollectionCard` renders no favorite or watchlist control. Every visitor, signed out included, also sees `CollectionShareButton` (`src/features/collections/components/collection-share-button.tsx`, `"use client"`, `Share2` icon): touch devices (`navigator.share` + `(pointer: coarse)`) open the native share sheet; other devices copy `location.origin + location.pathname` and show "Link copied" for 2 s; a dismissed sheet (`AbortError`) is silent. `generateMetadata` gives each collection its own title (`<name> · AllFranchisis`), description (falls back to `SITE_DESCRIPTION` in `src/lib/site.ts`) and Open Graph/Twitter image for link previews: cover poster `w500` first (WhatsApp drops images over ~600 KB), else the most-voted title's TMDB backdrop `w1280`; Twitter card is `summary` for posters, `summary_large_image` only for a backdrop. Favorite, watchlist and watch status load in parallel using `getCollectionFavorite`, `getCollectionWatchlisted` and `getCollectionWatch`; the three states remain independent.

Watch tracking (components in `src/features/library/watch/components/`, design in `docs/designs/watch-refactor.md`): `WatchPanel` sits above the grid.

| State | Panel shows |
| --- | --- |
| Signed out | "Sign in to track your progress" |
| No status | "Track this collection", `Start watching` (plan dialog), `I've seen it all` (confirm, then `markAllWatched`; hidden when the collection has no titles) |
| In Progress | `n / N`, bar, `Next up: <title · season>`, `Mark watched` |
| In Progress, plan finished | "Every title in your plan is watched", `Mark completed` |
| In Progress, empty plan | "No titles in your plan", `Edit plan` |
| Completed | `n / N`, bar, "Finished" |
| Completed, unticked in-plan titles | `n / N`, bar, "{n} new title(s) since you finished", `Continue watching` |

Signed-out and no-status states show no menu. With a status, the "More watch options" menu holds `Edit plan`, `Mark all watched` (confirm; hidden when no in-plan title is unticked, empty plan included) and `Stop tracking` (no confirm). `PlanDialog` ("What will you watch?") offers `All titles` (default) / `Recommended only` (hidden when no title is flagged) / `Choose titles` (checklist in watch order), confirmed by `Start watching`, or `Save plan` when editing; a new plan that is already fully ticked completes the collection and the dialog says so. With a status, each in-plan poster gets a 48px `TickButton` overlay (`aria-pressed`) and out-of-plan posters are muted; without one there are no ticks. `WatchProvider` owns a bottom `role="status"` snackbar, "Moved to Completed: {names}" with `Undo`, shown until dismissed or the page is left. Action errors render as `role="alert"`.

Cards inside a collection link to the **nested** media route (`/collections/<slug>/media/<type>/<id>`), not `/media/...`, so the media page can offer a back link to that collection. `MediaCard` takes an optional `collectionSlug` prop for this; `CollectionMediaBrowser` forwards it from the collection page.

### `CollectionMediaBrowser` (`"use client"`)

Filter row — All / Recommended / Movies / TV shows / Animated movies / Animated series — plus a sort `Select` dropdown (`aria-label="Sort media"`, icon + label per option): Collection order (default), Release date, TMDB rating. `Recommended` lists only titles with `CollectionMedia.isRecommended` and is hidden when none are flagged in the collection. Filters and sorts are client-side only. Items are keyed by `entry.key`; the optional `watch` prop (per-key `EntryWatch`) drives the `TickButton` overlay and `muted`. Grid is `sm:2 / lg:4 / xl:5` of `MediaCard`; any other filter that matches nothing shows an `Empty`.

`MediaCard`: a single link. It shows a 2:3 poster with a hairline ring (`object-contain`). Below it: the title, a mono meta line (`#NN` watch-order position from the optional `position` prop, the year, `Movie`/`TV show`, `Animated`) with `TMDB n.n` on the right. No overview. It links to `/media/{movie|tv}/{tmdbId}`. `CollectionMediaBrowser` derives `position` from the collection order, so the number stays fixed under any filter or sort. The grid is `2 / lg:4 / xl:5`. An optional `muted` prop dims out-of-plan entries. An optional `recommended` prop draws a small red "Recommended" badge on the poster; `CollectionMediaBrowser` passes it for flagged titles under every filter and sort except `Recommended` (where every card is flagged, so the badge is skipped).

### Dashboard (`/dashboard`)

`force-dynamic` + `auth.protect()`. Calls `getCurrentUser()` (DB row first; falls back to `syncCurrentUser()`, the lazy half of Clerk → `User` sync, only when the row is missing), greets the user by name, and shows a "Manage collections" link only when `isCollectionManager()` is true.

### Manager workspace (`/dashboard/collections`)

`force-dynamic` + `auth.protect()`. Non-managers get an "owner-only" notice with a link back to `/collections`; managers get `CollectionManager` (`"use client"`, the largest component at ~500 lines): a create-collection card (name, optional slug, description, cover URL; there is no backdrop field, and the actions no longer write `backdropUrl`), a TMDB search card that adds movies/TV to a selected collection, and a per-collection card listing current media with ordering controls, removal, and a per-title `Recommend`/`Recommended` toggle (`aria-pressed`, disabled while pending; on the first group row of a split show or on any unsplit entry) backed by the manager-gated `setMediaRecommended` Server Action. Every mutation is a Server Action from `src/features/collections/actions.ts`, each guarded by `requireCollectionManager()`. Expected failures (validation, a taken slug, TMDB errors, a stale order) return `{ error }` and show beside the form that caused them; client forms run through `useManagerAction` (`src/hooks/use-manager-action.ts`), shared with `FranchiseManager`.

The create and edit forms both include a `GenreMultiselect` dropdown (`src/features/collections/components/genre-multiselect.tsx`) that submits one `genres` entry per ticked genre; the actions sanitise that list against the fixed TMDB vocabulary in `src/features/collections/genres.ts`, which drops unknown values and canonicalises the order.

### In Progress & Completed (`/watching`, `/watched`)

Both are `force-dynamic` + `auth.protect()`, signed-in only (the header links and the `src/proxy.ts` matcher gate them). Each renders `WatchLibrary` over `listWatchLibrary(user.id, "WATCHING" | "WATCHED")` (most recently updated first) under a "Your library" header: an auto-fill grid of `WatchCard` (cover link, name, `n / N`, bar, and the same state actions as `WatchPanel` through the shared `StateAction`; `Next up` links to the nested media route, and an empty plan's `Edit plan` links to the collection page). No name search and no favorite state. Empty copy: "Nothing in progress" / "Open a collection and mark it as In Progress to see it here." and "Nothing completed yet" / "Open a collection and mark it as Completed to see it here." `WatchLibrary` wraps grid and empty state in `WatchProvider`, so Undo survives the last card leaving the list.

### Franchises (`/franchises`, `/franchises/[slug]`, `/dashboard/franchises`)

`/franchises` (`force-dynamic`) renders a `sm:3 / lg:4` grid of `FranchiseCard` (`src/features/franchises/components/franchise-card.tsx`, Server Component: cover, name, "N collections", `line-clamp-3` description) from cached `listFranchises()`, or an `Empty` "No franchises yet". `/franchises/[slug]` (`force-dynamic`, `notFound()` on unknown slug) shows a hero like collection detail (backdrop, scrim, cover, "All franchises" back link, collection-count badge, h1, description) and the franchise's collections in manager `displayOrder` through `CollectionBrowser`, with per-user status badges batch-loaded like `/collections` (cards show no hearts). Watch and favorite actions revalidate `/franchises` as a layout so status badges refresh there. `/dashboard/franchises` (`auth.protect()` + `isCollectionManager()`, owner-only notice otherwise) renders `FranchiseManager` (`"use client"`): create/edit/delete franchises, add collections from a select of non-members, remove, and up/down reorder with "Save collection order". Errors from actions render inline with `role="alert"`. `/dashboard` links to it as "Manage franchises".

### Favorites (`/favorites`)

`force-dynamic` + `auth.protect()`, also protected by `src/proxy.ts`. `listUserFavoriteCollections` returns only the current user's favorites, ordered by favorite `createdAt desc`, then `collectionId asc`, with media counts. Batched watch statuses retain In Progress/Completed badges. The shared `CollectionBrowser` renders searchable cards; empty copy is "No favorites yet" / "Click the heart on a collection to add it to your favorites." Removing the final favorite re-renders this empty state. Manager collection mutations invalidate `/favorites` alongside their existing `/collections` invalidation.

### Watchlist (`/watchlist`)

`force-dynamic` + `auth.protect()`, also protected by `src/proxy.ts`. `listUserWatchlistCollections` returns only the current user's watchlist, newest first. Batched watch statuses keep In Progress/Completed badges. Renders the shared `CollectionBrowser` under a "Your library" header; empty copy is "Your watchlist is empty" / "Click the bookmark on a collection to add it to your watchlist."

### Media detail (`/media/[mediaType]/[tmdbId]` and `/collections/[slug]/media/[mediaType]/[tmdbId]`)

Both routes are `revalidate = 3600`, TMDB-backed, and render the same shared component: `src/features/media/components/media-detail.tsx` (`MediaDetailView`). The page files only parse params and supply a back link, so media markup changes belong in the component, not the routes. Media detail is untouched by per-user watch status — it renders no per-user data and watch status is collection-level only.

`MediaDetailView` props: `mediaType`, `tmdbId`, optional `season` (from `?season=`), `basePath` (empty at the root route; `/collections/<slug>` inside a collection, used to keep season-switch links in the same context), `backHref`, and `backLabel`. Renders backdrop hero, poster, type/TMDB-score badges, and metadata; TV additionally resolves the season through `getTvSeasonDetails`. Invalid id or non-`movie`/`tv` segment → `notFound()`.

The nested route additionally loads the collection by slug and 404s if it is missing, and uses its name for the back label. It does **not** verify that the requested media actually belongs to the collection.

### Theming

Custom "DOOM 64" OKLCH palette in `src/app/globals.css`, defined for light (`:root`) and dark (`.dark`) with a `@theme inline` block mapping the tokens to Tailwind color utilities. Dark mode is class-based and toggled by `src/components/theme-toggle.tsx`. Display headings rely on the `font-heading` utility.
