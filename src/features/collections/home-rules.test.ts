import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dedupeShelves,
  formatYearSpan,
  mostVotedBackdrop,
  type OrderSource,
  sortCollections,
  summarizeOrder,
} from "./home-rules.ts";

const src = (o: Partial<OrderSource>): OrderSource => ({
  displayOrder: 0,
  groupOrders: [],
  mediaType: "MOVIE",
  title: "T",
  releaseYear: null,
  ...o,
});

test("summarizeOrder: empty collection", () => {
  assert.deepEqual(summarizeOrder([]), {
    movieCount: 0,
    showCount: 0,
    yearStart: null,
    yearEnd: null,
    firstTitle: null,
    firstYear: null,
  });
});

test("summarizeOrder: counts, span, and first entry by effective order", () => {
  // The split show's first group sits at 5, after Iron Man's 1, so Iron Man starts the order.
  assert.deepEqual(
    summarizeOrder([
      src({ displayOrder: 1, title: "Iron Man", releaseYear: 2008 }),
      src({
        displayOrder: 0,
        groupOrders: [5, 9],
        mediaType: "TV",
        title: "Agents",
        releaseYear: 2013,
      }),
      src({ displayOrder: 2, title: "Endgame", releaseYear: 2019 }),
    ]),
    {
      movieCount: 2,
      showCount: 1,
      yearStart: 2008,
      yearEnd: 2019,
      firstTitle: "Iron Man",
      firstYear: 2008,
    },
  );
});

test("summarizeOrder: a season group can start the order", () => {
  const s = summarizeOrder([
    src({ displayOrder: 3, title: "Film", releaseYear: 2010 }),
    src({
      displayOrder: 7,
      groupOrders: [0],
      mediaType: "TV",
      title: "Show",
      releaseYear: 2005,
    }),
  ]);
  assert.equal(s.firstTitle, "Show");
  assert.equal(s.firstYear, 2005);
});

test("summarizeOrder: undated titles give null years but keep the first title", () => {
  const s = summarizeOrder([src({ title: "Undated" })]);
  assert.equal(s.yearStart, null);
  assert.equal(s.yearEnd, null);
  assert.equal(s.firstTitle, "Undated");
  assert.equal(s.firstYear, null);
});

test("formatYearSpan", () => {
  assert.equal(formatYearSpan(2008, 2025), "2008–2025");
  assert.equal(formatYearSpan(2019, 2019), "2019");
  assert.equal(formatYearSpan(null, null), null);
});

const c = (id: string) => ({ id });

test("dedupeShelves: first shelf that shows a collection keeps it", () => {
  const out = dedupeShelves(
    [
      { title: "A", collections: [c("1"), c("2"), c("3")] },
      { title: "B", collections: [c("3"), c("4")] },
      { title: "C", collections: [c("1"), c("2")] },
    ],
    2,
  );
  // "3" was cut from A by the limit, so B may show it; C is empty and dropped.
  assert.deepEqual(out, [
    { title: "A", collections: [c("1"), c("2")] },
    { title: "B", collections: [c("3"), c("4")] },
  ]);
});

const row = (name: string, media: number, updated: string) => ({
  name,
  _count: { media },
  updatedAt: new Date(updated),
});

test("sortCollections: each sort, ties by name, input untouched", () => {
  const input = [
    row("Dune", 3, "2026-01-02"),
    row("alien", 3, "2026-01-01"),
    row("Barbie", 9, "2026-01-03"),
  ];
  const copy = [...input];
  const names = (sort: "name" | "titles" | "updated") =>
    sortCollections(input, sort).map((r) => r.name);
  assert.deepEqual(names("name"), ["alien", "Barbie", "Dune"]);
  assert.deepEqual(names("titles"), ["Barbie", "alien", "Dune"]);
  assert.deepEqual(names("updated"), ["Barbie", "Dune", "alien"]);
  assert.deepEqual(input, copy);
});

test("mostVotedBackdrop: highest voteCount with a backdrop wins", () => {
  assert.equal(
    mostVotedBackdrop([
      { backdropPath: "/iron.jpg", voteCount: 29216 },
      { backdropPath: null, voteCount: 99999 },
      { backdropPath: "/avengers.jpg", voteCount: 40411 },
      { backdropPath: "/unrated.jpg", voteCount: null },
    ]),
    "/avengers.jpg",
  );
  assert.equal(mostVotedBackdrop([{ backdropPath: null, voteCount: 5 }]), null);
  assert.equal(mostVotedBackdrop([]), null);
});
