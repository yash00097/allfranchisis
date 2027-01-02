import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendNewSeasons,
  availableSeasonNumbers,
  mapSeasonGroups,
  validateSeasonGroups,
} from "./season-groups.ts";

const tv = (seasons: number[] | undefined, count?: number) => ({
  id: 1,
  name: "Show",
  number_of_seasons: count,
  seasons: seasons?.map((season_number, id) => ({ id, season_number })),
});

test("availableSeasonNumbers sorts, dedupes, and falls back to the season count", () => {
  assert.deepEqual(availableSeasonNumbers(tv([2, 0, 1, 2])), [0, 1, 2]);
  assert.deepEqual(availableSeasonNumbers(tv([], 3)), [1, 2, 3]);
  assert.deepEqual(availableSeasonNumbers(tv(undefined)), []);
});

test("validateSeasonGroups accepts an exact contiguous split and sorts it", () => {
  assert.deepEqual(
    validateSeasonGroups([{ seasons: [2, 1] }, { seasons: [3] }], [1, 2, 3]),
    [[1, 2], [3]],
  );
});

test("validateSeasonGroups rejects bad splits", () => {
  const check = (groups: number[][]) => () =>
    validateSeasonGroups(
      groups.map((seasons) => ({ seasons })),
      [1, 2, 3],
    );
  const exactlyOnce = /contain each TMDB season exactly once/;
  assert.throws(check([]), /At least one season group/);
  assert.throws(check([[1, 2, 3], []]), /cannot be empty/);
  assert.throws(check([[1, 3], [2]]), /contiguous/);
  assert.throws(check([[1, 2]]), exactlyOnce);
  assert.throws(
    check([
      [1, 2],
      [2, 3],
    ]),
    exactlyOnce,
  );
  assert.throws(check([[1, 2, 3, 4]]), exactlyOnce);
});

test("mapSeasonGroups sorts stored groups, or builds one unsaved group", () => {
  const stored = (id: string, displayOrder: number, seasons: number[]) => ({
    id,
    groupOrder: 0,
    displayOrder,
    seasons: seasons.map((seasonNumber) => ({ seasonNumber })),
  });
  assert.deepEqual(
    mapSeasonGroups(
      [stored("b", 5, [3]), stored("a", 1, [2, 1])],
      [1, 2, 3],
      9,
    ),
    [
      { id: "a", groupOrder: 0, displayOrder: 1, seasonNumbers: [1, 2] },
      { id: "b", groupOrder: 0, displayOrder: 5, seasonNumbers: [3] },
    ],
  );
  assert.deepEqual(mapSeasonGroups([], [1, 2], 9), [
    { id: null, groupOrder: 0, displayOrder: 9, seasonNumbers: [1, 2] },
  ]);
});

test("appendNewSeasons puts each new season beside its neighbor", () => {
  const group = (seasonNumbers: number[]) => ({
    id: "g",
    groupOrder: 0,
    displayOrder: 0,
    seasonNumbers,
  });
  const groups = [group([1]), group([2])];
  assert.equal(appendNewSeasons(groups, [1, 2]), groups);
  assert.deepEqual(
    appendNewSeasons(groups, [1, 2, 3, 4]).map((g) => g.seasonNumbers),
    [[1], [2, 3, 4]],
  );

  const place = (stored: number[][], available: number[]) => {
    const next = appendNewSeasons(stored.map(group), available).map(
      (g) => g.seasonNumbers,
    );
    // Whatever a refresh stores must still be a split the dialog can save.
    validateSeasonGroups(
      next.map((seasons) => ({ seasons })),
      available,
    );
    return next;
  };
  // Specials join the group with the earliest season.
  assert.deepEqual(place([[1, 2], [3]], [0, 1, 2, 3]), [[0, 1, 2], [3]]);
  // Groups arrive in display order, which need not be season order.
  assert.deepEqual(place([[3], [1, 2]], [0, 1, 2, 3, 4]), [
    [3, 4],
    [0, 1, 2],
  ]);
  assert.deepEqual(place([[1], [3]], [1, 2, 3]), [[1, 2], [3]]);
});
