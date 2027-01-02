import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { ExpectedError } from "../../lib/expected-error.ts";
import { TmdbError } from "../../lib/tmdb/errors.ts";
import {
  argsOf,
  calls,
  denyAccess,
  names,
  Prisma,
  reset,
} from "../../test/stubs.ts";
import {
  addMediaToCollection,
  createCollection,
  deleteCollection,
  refreshTvSeasonSeparation,
  removeMediaFromCollection,
  reorderCollectionMedia,
  saveSeasonSeparation,
  searchCollectionMedia,
  setMediaRecommended,
  updateCollection,
} from "./actions.ts";

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields))
    for (const item of [value].flat()) data.append(key, item);
  return data;
};

const REFRESH = [
  ["revalidateTag", "collections", { expire: 0 }],
  ["revalidatePath", "/collections"],
  ["revalidatePath", "/favorites"],
  ["revalidatePath", "/watchlist"],
  ["revalidatePath", "/dashboard/collections"],
];
const endsWithRefresh = () => assert.deepEqual(calls.slice(-5), REFRESH);

const key = {
  collectionId_mediaItemId: { collectionId: "c1", mediaItemId: "s1" },
};
const ids = { collectionId: "c1", mediaItemId: "s1" };
const show = {
  name: "Show",
  first_air_date: "2020-01-02",
  number_of_seasons: 3,
  number_of_episodes: 30,
  vote_average: 8,
  vote_count: 100,
  genres: [{ id: 16, name: "Animation" }],
  seasons: [1, 2, 3].map((n) => ({ id: n, season_number: n })),
};
const parent = (groups: number[][] = []) => ({
  displayOrder: 4,
  mediaItem: { mediaType: "TV", tmdbId: 7 },
  seasonGroups: groups.map((seasons, i) => ({
    id: `g${i}`,
    groupOrder: i,
    displayOrder: i,
    seasons: seasons.map((seasonNumber) => ({ seasonNumber })),
  })),
});

beforeEach(() => reset());

test("every action checks the manager before reading or writing", async () => {
  const actions = [
    createCollection,
    updateCollection,
    deleteCollection,
    addMediaToCollection,
    saveSeasonSeparation,
    refreshTvSeasonSeparation,
    removeMediaFromCollection,
    setMediaRecommended,
    reorderCollectionMedia,
  ];
  for (const action of actions) {
    reset();
    denyAccess("Collection manager access required.");
    await assert.rejects(action(form({})), /manager access required/);
    assert.deepEqual(calls, []);
  }
  await assert.rejects(searchCollectionMedia("dune"), /manager access/);
});

test("create and update normalize fields and keep their own messages", async () => {
  const fields = {
    name: " Star Wars ",
    description: "d",
    genres: ["Western", "Bogus", "Action"],
  };
  const data = {
    name: "Star Wars",
    slug: "star-wars",
    description: "d",
    genres: ["Action", "Western"],
    coverImageUrl: null,
  };
  await createCollection(form(fields));
  assert.deepEqual(argsOf("collection.create"), [[{ data }]]);
  endsWithRefresh();

  reset();
  await updateCollection(
    form({ ...fields, id: "c1", slug: "A B", coverImageUrl: "/x.jpg" }),
  );
  assert.deepEqual(argsOf("collection.update"), [
    [
      {
        where: { id: "c1" },
        data: { ...data, slug: "a-b", coverImageUrl: "/x.jpg" },
      },
    ],
  ]);
  endsWithRefresh();

  assert.deepEqual(await createCollection(form({ name: "x" })), {
    error: "Name, slug, and description are required.",
  });
  assert.deepEqual(await updateCollection(form(fields)), {
    error: "Collection fields are required.",
  });
});

test("a taken slug is returned; any other database error is thrown", async () => {
  const fields = form({ id: "c1", name: "x", description: "d" });
  const fail = (cause: Error) => () => {
    throw cause;
  };
  const taken = new Prisma.PrismaClientKnownRequestError("P2002");
  for (const [action, call] of [
    [createCollection, "collection.create"],
    [updateCollection, "collection.update"],
  ] as const) {
    reset({ [call]: fail(taken) });
    assert.deepEqual(await action(fields), {
      error: "A collection with this slug already exists.",
    });
    assert.ok(!names().includes("revalidatePath"));

    reset({ [call]: fail(new Error("db down")) });
    await assert.rejects(action(fields), /db down/);
  }
});

test("TMDB failures are returned and reported; bad queries are only returned", async () => {
  const down = new TmdbError("TMDB request timed out.");
  const fail = (cause: Error) => () => {
    throw cause;
  };
  const expected = { error: "TMDB request timed out." };
  reset({ searchTmdb: fail(down), getTvDetails: fail(down) });
  assert.deepEqual(await searchCollectionMedia("dune"), expected);
  assert.deepEqual(
    await addMediaToCollection(
      form({ collectionId: "c1", tmdbId: "7", mediaType: "TV" }),
    ),
    expected,
  );
  assert.deepEqual(argsOf("captureException"), [[down], [down]]);

  reset({ searchTmdb: fail(new ExpectedError("too short")) });
  assert.deepEqual(await searchCollectionMedia("d"), { error: "too short" });
  assert.deepEqual(argsOf("captureException"), []);
});

test("searchCollectionMedia returns movies and shows only", async () => {
  reset({
    searchTmdb: {
      results: [
        { id: 1, media_type: "movie", title: "Dune" },
        { id: 2, media_type: "person", name: "Someone" },
      ],
    },
  });
  const result = await searchCollectionMedia("dune");
  assert.equal(result.error, undefined);
  assert.deepEqual("results" in result && result.results.map((r) => r.id), [1]);
});

test("delete and remove refresh every list", async () => {
  assert.deepEqual(await deleteCollection(form({})), {
    error: "Collection ID is required.",
  });
  await deleteCollection(form({ id: "c1" }));
  assert.deepEqual(argsOf("collection.delete"), [[{ where: { id: "c1" } }]]);
  endsWithRefresh();

  reset();
  await removeMediaFromCollection(form(ids));
  assert.deepEqual(names().slice(0, 3), [
    "requireCollectionManager",
    "collectionMedia.delete",
    "collection.update",
  ]);
  endsWithRefresh();
});

test("setMediaRecommended skips the library pages and ignores bad values", async () => {
  assert.deepEqual(
    await setMediaRecommended(form({ ...ids, recommended: "yes" })),
    { error: "Invalid recommended state." },
  );
  assert.deepEqual(names(), ["requireCollectionManager"]);

  await setMediaRecommended(form({ ...ids, recommended: "true" }));
  assert.deepEqual(argsOf("collectionMedia.update"), [
    [{ where: key, data: { isRecommended: true } }],
  ]);
  assert.deepEqual(calls.slice(-3), [REFRESH[0], REFRESH[1], REFRESH[4]]);
});

test("addMediaToCollection caches the same metadata on create and update", async () => {
  reset({
    getTvDetails: show,
    "mediaItem.upsert": { id: "s1" },
    "collectionMedia.count": 6,
  });
  await addMediaToCollection(
    form({ collectionId: "c1", tmdbId: "7", mediaType: "TV" }),
  );
  const metadata = {
    title: "Show",
    overview: null,
    posterPath: null,
    backdropPath: null,
    releaseDate: new Date("2020-01-02T00:00:00.000Z"),
    genres: ["Animation"],
    runtime: null,
    seasonCount: 3,
    episodeCount: 30,
    voteAverage: 8,
    voteCount: 100,
    isAnimated: true,
  };
  assert.deepEqual(argsOf("mediaItem.upsert"), [
    [
      {
        where: { tmdbId_mediaType: { tmdbId: 7, mediaType: "TV" } },
        update: metadata,
        create: { tmdbId: 7, mediaType: "TV", ...metadata },
      },
    ],
  ]);
  assert.deepEqual(argsOf("collectionMedia.upsert"), [
    [{ where: key, update: {}, create: { ...ids, displayOrder: 6 } }],
  ]);
  endsWithRefresh();
});

test("addMediaToCollection reads the movie fields and rejects bad input", async () => {
  reset({
    getMovieDetails: { title: "Film", release_date: "", runtime: 90 },
    "mediaItem.upsert": { id: "s1" },
  });
  await addMediaToCollection(
    form({ collectionId: "c1", tmdbId: "7", mediaType: "MOVIE" }),
  );
  const [[{ update }]] = argsOf("mediaItem.upsert") as [
    [{ update: Record<string, unknown> }],
  ];
  assert.equal(update.runtime, 90);
  assert.equal(update.releaseDate, null);
  assert.equal(update.isAnimated, false);

  for (const bad of [
    { tmdbId: "0" },
    { mediaType: "BOOK" },
    { collectionId: "" },
  ])
    assert.deepEqual(
      await addMediaToCollection(
        form({ collectionId: "c1", tmdbId: "7", mediaType: "TV", ...bad }),
      ),
      { error: "Invalid media selection." },
    );
});

test("saveSeasonSeparation replaces the entry in place", async () => {
  reset({
    getTvDetails: show,
    "collectionMedia.findUnique": parent(),
    "collectionMedia.findMany": [
      { mediaItemId: "m1", displayOrder: 0, seasonGroups: [] },
      { mediaItemId: "s1", displayOrder: 1, seasonGroups: [] },
      { mediaItemId: "m2", displayOrder: 2, seasonGroups: [] },
    ],
  });
  await saveSeasonSeparation(
    form({ ...ids, groups: '[{"seasons":[1,2]},{"seasons":[3]}]' }),
  );
  const [[, groupValues], [, mediaValues]] = argsOf("$executeRaw") as [
    [string, unknown[]],
    [string, unknown[]],
  ];
  assert.deepEqual(groupValues[1], [1, 2]);
  assert.deepEqual(mediaValues.slice(0, 2), [
    ["m1", "m2"],
    [0, 3],
  ]);
  assert.deepEqual(names(), [
    "requireCollectionManager",
    "collectionMedia.findUnique",
    "getTvDetails",
    "$transaction",
    "collectionMedia.findMany",
    "collectionMediaSeasonGroup.deleteMany",
    "collectionMediaSeasonGroup.createMany",
    "collectionMediaSeason.createMany",
    "$executeRaw",
    "$executeRaw",
    "mediaItem.update",
    "collection.update",
    ...REFRESH.map(([name]) => name),
  ]);
});

test("season actions reject movies and bad splits before writing", async () => {
  const groups = '[{"seasons":[1,3]},{"seasons":[2]}]';
  reset({ getTvDetails: show, "collectionMedia.findUnique": parent() });
  assert.deepEqual(await saveSeasonSeparation(form({ ...ids, groups })), {
    error: "Season groups must contain contiguous seasons.",
  });
  assert.ok(!names().includes("$transaction"));
  for (const bad of ['[{"seasons":["1"]}]', "not json", ""])
    assert.deepEqual(
      await saveSeasonSeparation(form({ ...ids, groups: bad })),
      { error: "Invalid season grouping." },
    );

  reset({
    "collectionMedia.findUnique": { mediaItem: { mediaType: "MOVIE" } },
  });
  assert.deepEqual(await saveSeasonSeparation(form({ ...ids, groups })), {
    error: "Only TV media can be separated by season.",
  });
  assert.deepEqual(await refreshTvSeasonSeparation(form(ids)), {
    error: "Only TV media can be refreshed by season.",
  });
});

test("refreshTvSeasonSeparation appends new seasons, or only updates counts", async () => {
  reset({
    getTvDetails: show,
    "collectionMedia.findUnique": parent([[1], [2]]),
  });
  const result = await refreshTvSeasonSeparation(form(ids));
  assert.ok(result.error === undefined);
  assert.deepEqual(result.seasonNumbers, [1, 2, 3]);
  assert.deepEqual(
    result.groups.map((group) => group.seasonNumbers),
    [[1], [2, 3]],
  );
  assert.deepEqual(argsOf("collectionMediaSeason.createMany"), [
    [{ data: [{ groupId: "g1", seasonNumber: 3 }], skipDuplicates: true }],
  ]);
  assert.ok(names().includes("collection.update"));
  endsWithRefresh();

  // Specials go to the first group while Season 3 goes to the last.
  reset({
    getTvDetails: {
      ...show,
      seasons: [0, 1, 2, 3].map((n) => ({ id: n, season_number: n })),
    },
    "collectionMedia.findUnique": parent([[1], [2]]),
  });
  await refreshTvSeasonSeparation(form(ids));
  assert.deepEqual(argsOf("collectionMediaSeason.createMany"), [
    [
      {
        data: [
          { groupId: "g0", seasonNumber: 0 },
          { groupId: "g1", seasonNumber: 3 },
        ],
        skipDuplicates: true,
      },
    ],
  ]);

  reset({ getTvDetails: show, "collectionMedia.findUnique": parent() });
  await refreshTvSeasonSeparation(form(ids));
  assert.deepEqual(argsOf("mediaItem.update"), [
    [{ where: { id: "s1" }, data: { seasonCount: 3, episodeCount: 30 } }],
  ]);
  assert.ok(!names().includes("collection.update"));
  endsWithRefresh();
});

test("reorderCollectionMedia writes the order, or rejects a stale one", async () => {
  const rows = [
    { mediaItemId: "m1", seasonGroups: [] },
    { mediaItemId: "s1", seasonGroups: [{ id: "g1" }] },
  ];
  const stale = {
    error: "Collection order is out of date. Refresh and try again.",
  };
  reset({ "collectionMedia.findMany": rows, $executeRaw: 1 });
  const order = (keys: string[]) =>
    reorderCollectionMedia(
      form({ collectionId: "c1", mediaKeys: JSON.stringify(keys) }),
    );
  assert.deepEqual(await order(["group:g1", "m1"]), {});
  endsWithRefresh();
  assert.deepEqual(await order(["group:g1"]), stale);
  assert.deepEqual(await order(["group:g1", "group:g1"]), stale);

  reset({ "collectionMedia.findMany": rows, $executeRaw: 0 });
  assert.deepEqual(await order(["group:g1", "media:m1"]), stale);
  assert.ok(!names().includes("revalidatePath"));

  assert.deepEqual(
    await reorderCollectionMedia(form({ collectionId: "c1", mediaKeys: "{" })),
    { error: "Invalid collection order." },
  );
});
