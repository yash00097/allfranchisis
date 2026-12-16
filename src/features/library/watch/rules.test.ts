import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildEntries,
  buildWatchView,
  deriveState,
  keySet,
  planRows,
  resolveUndo,
  rowsForEntries,
  type TitledSource,
} from "./rules.ts";

const source = (
  mediaItemId: string,
  displayOrder: number,
  {
    groups = [],
    title = mediaItemId,
    tmdbId = 1,
  }: { groups?: [number, number[]][]; title?: string; tmdbId?: number } = {},
): TitledSource => ({
  mediaItemId,
  displayOrder,
  isRecommended: false,
  mediaItem: { title, tmdbId, mediaType: groups.length ? "TV" : "MOVIE" },
  seasonGroups: groups.map(([order, seasons], index) => ({
    id: `${mediaItemId}-g${index + 1}`,
    displayOrder: order,
    seasons: seasons.map((seasonNumber) => ({ seasonNumber })),
  })),
});

const media = () => [
  source("m1", 0),
  source("s1", 1, {
    groups: [
      [1, [2, 1]],
      [3, [3]],
    ],
  }),
  source("m2", 2),
];

const view = (input: Partial<Parameters<typeof buildWatchView>[0]> = {}) =>
  buildWatchView({
    slug: "c",
    entries: buildEntries(media()),
    status: "WATCHING",
    scope: "ALL",
    plan: new Set(),
    progress: new Set(),
    ...input,
  });

test("buildEntries splits groups, sorts by displayOrder, labels seasons", () => {
  const entries = buildEntries(media());
  assert.deepEqual(
    entries.map((e) => e.key),
    ["m1:whole", "s1:1.2", "m2:whole", "s1:3"],
  );
  assert.deepEqual(
    entries.map((e) => e.seasonLabel),
    [null, "Seasons 1-2", null, "Season 3"],
  );
});

test("rowsForEntries adds the whole-title row only when every group of a show is selected", () => {
  const all = buildEntries(media());
  const [m1, first, , second] = all;
  const whole = { mediaItemId: "s1", seasonNumber: -1 };

  assert.deepEqual(
    keySet(rowsForEntries([first, second], all, new Set())),
    keySet([
      { mediaItemId: "s1", seasonNumber: 1 },
      { mediaItemId: "s1", seasonNumber: 2 },
      { mediaItemId: "s1", seasonNumber: 3 },
      whole,
    ]),
  );
  assert.deepEqual(rowsForEntries([second], all, new Set()), [
    { mediaItemId: "s1", seasonNumber: 3 },
  ]);
  assert.deepEqual(rowsForEntries([m1], all, new Set()), [
    { mediaItemId: "m1", seasonNumber: -1 },
  ]);

  const firstDone = keySet([
    { mediaItemId: "s1", seasonNumber: 1 },
    { mediaItemId: "s1", seasonNumber: 2 },
  ]);
  assert.deepEqual(rowsForEntries([second], all, firstDone), [
    { mediaItemId: "s1", seasonNumber: 3 },
    whole,
  ]);
});

test("deriveState covers every state", () => {
  assert.equal(deriveState(null, 0, 5), "NONE");
  assert.equal(deriveState("WATCHING", 2, 5), "IN_PROGRESS");
  assert.equal(deriveState("WATCHING", 5, 5), "PLAN_FINISHED");
  assert.equal(deriveState("WATCHING", 0, 0), "EMPTY_PLAN");
  assert.equal(deriveState("WATCHED", 5, 5), "COMPLETED");
  assert.equal(deriveState("WATCHED", 4, 5), "COMPLETED_NEW_TITLES");
  assert.equal(deriveState("WATCHED", 0, 0), "COMPLETED");
});

test("buildWatchView: no status shows no per-entry ticks but keeps plan options", () => {
  const result = view({ status: null });
  const keys = ["m1:whole", "s1:1.2", "m2:whole", "s1:3"];
  assert.deepEqual(result.entries, {});
  assert.equal(result.planOptions.length, keys.length);
  assert.equal(result.state, "NONE");
  assert.deepEqual(result.selectedKeys, keys);
});

test("buildWatchView: CUSTOM plan marks out-of-plan entries and picks next up in watch order", () => {
  const result = view({
    scope: "CUSTOM",
    plan: keySet(planRows([{ mediaItemId: "m2", seasonNumbers: null }])),
  });
  assert.equal(result.entries["m1:whole"].inPlan, false);
  assert.equal(result.total, 1);
  assert.equal(result.nextUp?.key, "m2:whole");
});

test("buildWatchView: next up href and label for a season group", () => {
  const result = view({
    entries: buildEntries([
      source("s1", 0, { groups: [[0, [2]]], title: "Show", tmdbId: 99 }),
    ]),
  });
  assert.equal(result.nextUp?.href, "/collections/c/media/tv/99?season=2");
  assert.equal(result.nextUp?.label, "Show · Season 2");
  assert.deepEqual(result.nextUp?.ref, {
    mediaItemId: "s1",
    seasonNumbers: [2],
  });
});

test("buildWatchView: whole-title tick marks every group of that show watched", () => {
  const { entries } = view({ progress: new Set(["s1:-1"]) });
  assert.equal(entries["s1:1.2"].watched, true);
  assert.equal(entries["s1:3"].watched, true);
  assert.equal(entries["m1:whole"].watched, false);
});

test("resolveUndo restores the origin collection to its previous status", () => {
  const undo = (previous?: "WATCHING" | "WATCHED" | null) =>
    resolveUndo("c", ["c", "other"], previous);
  const reopenAll = { deleteOrigin: false, reopen: ["c", "other"] };

  assert.deepEqual(undo(), reopenAll);
  assert.deepEqual(undo(null), { deleteOrigin: true, reopen: ["other"] });
  assert.deepEqual(undo("WATCHING"), reopenAll);
  assert.deepEqual(undo("WATCHED"), { deleteOrigin: false, reopen: ["other"] });
});
