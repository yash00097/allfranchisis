import assert from "node:assert/strict";
import { test } from "node:test";
import { argsOf, calls, reset } from "../../../test/stubs.ts";
import { withWatchStatuses } from "./queries.ts";

const collections = [
  { id: "c1", name: "A" },
  { id: "c2", name: "B" },
];

test("withWatchStatuses adds the viewer's statuses in order", async () => {
  reset({
    "userCollectionStatus.findMany": [
      { collectionId: "c2", status: "WATCHED" },
    ],
  });
  assert.deepEqual(await withWatchStatuses("u1", collections), [
    { id: "c1", name: "A", status: null },
    { id: "c2", name: "B", status: "WATCHED" },
  ]);
  assert.deepEqual(argsOf("userCollectionStatus.findMany"), [
    [
      {
        where: { userId: "u1", collectionId: { in: ["c1", "c2"] } },
        select: { collectionId: true, status: true },
      },
    ],
  ]);
});

test("withWatchStatuses does not query when signed out or empty", async () => {
  reset();
  assert.deepEqual(
    (await withWatchStatuses(undefined, collections)).map((c) => c.status),
    [null, null],
  );
  assert.deepEqual(await withWatchStatuses("u1", []), []);
  assert.deepEqual(calls, []);
});
