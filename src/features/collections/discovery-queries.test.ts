import assert from "node:assert/strict";
import { test } from "node:test";
import { reset } from "../../test/stubs.ts";
import { listCollectionDiscovery } from "./discovery-queries.ts";

test("listCollectionDiscovery keeps the ranking and drops deleted collections", async () => {
  const rows = ["a", "b", "c"].map((id) => ({ id }));
  reset({
    "collection.findMany": ({ where }: { where?: { id: { in: string[] } } }) =>
      where ? rows.filter(({ id }) => where.id.in.includes(id)) : rows,
    "userCollectionFavorite.groupBy": [
      { collectionId: "c" },
      { collectionId: "gone" },
      { collectionId: "a" },
    ],
    "userCollectionStatus.groupBy": [{ collectionId: "b" }],
  });
  assert.deepEqual(await listCollectionDiscovery(), {
    recentlyUpdated: rows,
    mostFavorited: [{ id: "c" }, { id: "a" }],
    mostWatched: [{ id: "b" }],
  });
});
