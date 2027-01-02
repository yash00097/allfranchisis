import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { argsOf, names, reset } from "../../../test/stubs.ts";
import {
  editPlan,
  setEntryWatched,
  setWatchStatus,
  startWatching,
} from "./actions.ts";

// A film and a show split into seasons 1-2 and 3.
const media = [
  {
    mediaItemId: "m1",
    displayOrder: 0,
    isRecommended: true,
    mediaItem: { title: "Film", tmdbId: 1, mediaType: "MOVIE" },
    seasonGroups: [],
  },
  {
    mediaItemId: "s1",
    displayOrder: 1,
    isRecommended: false,
    mediaItem: { title: "Show", tmdbId: 2, mediaType: "TV" },
    seasonGroups: [
      {
        id: "g1",
        displayOrder: 1,
        seasons: [{ seasonNumber: 1 }, { seasonNumber: 2 }],
      },
      { id: "g2", displayOrder: 2, seasons: [{ seasonNumber: 3 }] },
    ],
  },
];
const row = (mediaItemId: string, seasonNumber: number) => ({
  mediaItemId,
  seasonNumber,
});
const FILM = row("m1", -1);
const SHOW = row("s1", -1);
const key = { userId: "u1", collectionId: "c1" };
const where = { userId_collectionId: key };
const FIRST_GROUP = { mediaItemId: "s1", seasonNumbers: [1, 2] };

const setup = (responses: Record<string, unknown> = {}) =>
  reset({
    "collection.findUnique": { id: "c1", slug: "mcu", name: "MCU", media },
    "userMediaProgress.findMany": [],
    "userCollectionPlanItem.findMany": [],
    "userCollectionStatus.updateMany": { count: 1 },
    ...responses,
  });

beforeEach(() => setup());

test("startWatching saves the plan, and completes one that is already ticked", async () => {
  const input = { slug: "mcu", scope: "ALL", entries: [] } as const;
  const plan = { ...input, entries: [] };
  assert.deepEqual(await startWatching(plan), {
    error: null,
    completed: false,
  });
  assert.deepEqual(argsOf("userCollectionStatus.update"), []);

  setup({ "userMediaProgress.findMany": [FILM, SHOW] });
  assert.deepEqual(await startWatching(plan), { error: null, completed: true });
  assert.deepEqual(argsOf("userCollectionStatus.update"), [
    [{ where, data: { status: "WATCHED" } }],
  ]);
});

test("editPlan replaces custom rows and completes only an In Progress collection", async () => {
  setup({ "userMediaProgress.findMany": [FILM] });
  const result = await editPlan({
    slug: "mcu",
    scope: "CUSTOM",
    entries: [{ mediaItemId: "m1", seasonNumbers: null }],
  });
  assert.deepEqual(result, { error: null, completed: true });
  assert.deepEqual(argsOf("userCollectionPlanItem.createMany"), [
    [{ data: [{ ...key, ...FILM }], skipDuplicates: true }],
  ]);
  assert.deepEqual(argsOf("userCollectionStatus.updateMany"), [
    [{ where: key, data: { scope: "CUSTOM" } }],
    [{ where: { ...key, status: "WATCHING" }, data: { status: "WATCHED" } }],
  ]);

  setup({ "userCollectionStatus.updateMany": { count: 0 } });
  assert.deepEqual(await editPlan({ slug: "mcu", scope: "ALL", entries: [] }), {
    error: "Start this collection first.",
    completed: false,
  });
  assert.deepEqual(argsOf("userCollectionPlanItem.deleteMany"), []);
});

test("setWatchStatus refuses Completed until the plan is ticked", async () => {
  const complete = () => setWatchStatus({ slug: "mcu", status: "WATCHED" });
  setup({ "userCollectionStatus.findUnique": { scope: "ALL" } });
  assert.deepEqual(await complete(), {
    error: "Some titles in your plan are not watched yet.",
  });
  assert.ok(!names().includes("revalidatePath"));

  setup({
    "userCollectionStatus.findUnique": { scope: "ALL" },
    "userMediaProgress.findMany": [FILM, SHOW],
  });
  assert.deepEqual(await complete(), { error: null });
  assert.deepEqual(names().slice(0, 7), [
    "requireCurrentUser",
    "$transaction",
    "collection.findUnique",
    "userCollectionStatus.findUnique",
    "userCollectionPlanItem.findMany",
    "userMediaProgress.findMany",
    "userCollectionStatus.update",
  ]);

  // Continue watching needs no plan check.
  setup({ "userCollectionStatus.findUnique": { scope: "ALL" } });
  await setWatchStatus({ slug: "mcu", status: "WATCHING" });
  assert.ok(!names().includes("userMediaProgress.findMany"));
});

test("unticking one group keeps its siblings and reopens the collection", async () => {
  setup({
    "userMediaProgress.findMany": [SHOW],
    "userCollectionStatus.findUnique": { status: "WATCHED", scope: "ALL" },
  });
  const result = await setEntryWatched({
    slug: "mcu",
    entry: FIRST_GROUP,
    watched: false,
  });
  assert.deepEqual(result, {
    error: null,
    inserted: [],
    completed: [],
    reopened: true,
  });
  assert.deepEqual(argsOf("userMediaProgress.createMany"), [
    [{ data: [{ userId: "u1", ...row("s1", 3) }], skipDuplicates: true }],
  ]);
  assert.deepEqual(argsOf("userMediaProgress.deleteMany"), [
    [
      {
        where: {
          userId: "u1",
          mediaItemId: "s1",
          seasonNumber: { in: [1, 2, -1] },
        },
      },
    ],
  ]);
  assert.deepEqual(argsOf("userCollectionStatus.updateMany"), [
    [{ where: { ...key, status: "WATCHED" }, data: { status: "WATCHING" } }],
  ]);
  assert.ok(!names().includes("userCollectionPlanItem.findMany"));
});

test("unticking an out-of-plan or In Progress entry does not reopen", async () => {
  const untick = () =>
    setEntryWatched({
      slug: "mcu",
      entry: { mediaItemId: "m1", seasonNumbers: null },
      watched: false,
    });
  setup({
    "userCollectionStatus.findUnique": { status: "WATCHED", scope: "CUSTOM" },
    "userCollectionPlanItem.findMany": [SHOW],
  });
  assert.equal((await untick()).reopened, false);
  assert.deepEqual(argsOf("userMediaProgress.deleteMany"), [
    [{ where: { userId: "u1", mediaItemId: "m1" } }],
  ]);

  setup({
    "userCollectionStatus.findUnique": { status: "WATCHING", scope: "ALL" },
  });
  assert.equal((await untick()).reopened, false);
  assert.deepEqual(argsOf("userCollectionStatus.updateMany"), []);
});

test("ticking inserts missing rows and reports completed collections", async () => {
  setup({
    "userMediaProgress.findMany": [FILM, row("s1", 1), row("s1", 2), SHOW],
    "userCollectionStatus.findMany": [
      {
        collectionId: "c1",
        scope: "ALL",
        collection: { slug: "mcu", name: "MCU", media },
      },
    ],
  });
  const result = await setEntryWatched({
    slug: "mcu",
    entry: { mediaItemId: "s1", seasonNumbers: [3] },
    watched: true,
  });
  assert.deepEqual(result, {
    error: null,
    inserted: [row("s1", 3)],
    completed: [{ slug: "mcu", name: "MCU" }],
    reopened: false,
  });
});

test("bad input never opens a transaction", async () => {
  const entry = FIRST_GROUP;
  const results = [
    await setEntryWatched({ slug: "", entry, watched: true }),
    await setEntryWatched({
      slug: "mcu",
      entry: { mediaItemId: "s1" } as never,
      watched: true,
    }),
    await startWatching({ slug: "mcu", scope: "CUSTOM", entries: [] }),
    await setWatchStatus({ slug: "mcu", status: "DONE" as never }),
  ];
  assert.deepEqual(
    results.map((result) => result.error),
    [
      "Collection is required.",
      "That title is not in this collection.",
      "Choose at least one title.",
      "Invalid watch status.",
    ],
  );
  assert.ok(!names().includes("$transaction"));
});
