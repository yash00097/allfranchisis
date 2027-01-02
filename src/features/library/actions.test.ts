import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { argsOf, calls, denyAccess, names, reset } from "../../test/stubs.ts";
import { setCollectionFavorite, setCollectionWatchlist } from "./actions.ts";

const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const member = { userId: "u1", collectionId: "c1" };
const cases = [
  {
    action: setCollectionFavorite,
    field: "favorite",
    model: "userCollectionFavorite",
    failure: "Could not update favorites. Please try again.",
    refresh: [
      ["revalidateTag", "collection-discovery", { expire: 0 }],
      ["revalidatePath", "/collections"],
      ["revalidatePath", "/collections/mcu"],
      ["revalidatePath", "/watching"],
      ["revalidatePath", "/watched"],
      ["revalidatePath", "/favorites"],
      ["revalidatePath", "/watchlist"],
      ["revalidatePath", "/franchises", "layout"],
    ],
  },
  {
    action: setCollectionWatchlist,
    field: "watchlist",
    model: "userCollectionWatchlist",
    failure: "Could not update watchlist. Please try again.",
    refresh: [
      ["revalidatePath", "/collections/mcu"],
      ["revalidatePath", "/watchlist"],
    ],
  },
];

beforeEach(() => reset());

for (const { action, field, model, failure, refresh } of cases) {
  test(`${field}: adds and removes for the current user, then refreshes`, async () => {
    for (const [value, call, args] of [
      ["true", `${model}.createMany`, { data: [member], skipDuplicates: true }],
      ["false", `${model}.deleteMany`, { where: member }],
    ] as const) {
      reset({ "collection.findUnique": { id: "c1" } });
      const result = await action(form({ slug: " mcu ", [field]: value }));
      assert.deepEqual(result, { error: null });
      assert.deepEqual(calls, [
        ["requireCurrentUser"],
        [
          "collection.findUnique",
          { where: { slug: "mcu" }, select: { id: true } },
        ],
        [call, args],
        ...refresh,
      ]);
    }
  });

  test(`${field}: rejects bad input without touching the database`, async () => {
    const required = { error: "Collection is required." };
    const invalid = { error: `Invalid ${field} state.` };
    assert.deepEqual(await action(form({ [field]: "true" })), required);
    assert.deepEqual(
      await action(form({ slug: new Blob(["x"]), [field]: "true" })),
      required,
    );
    assert.deepEqual(await action(form({ slug: "mcu" })), invalid);
    assert.deepEqual(
      await action(form({ slug: "mcu", [field]: "TRUE" })),
      invalid,
    );
    assert.ok(names().every((name) => name === "requireCurrentUser"));

    reset();
    denyAccess("Authentication required.");
    await assert.rejects(
      action(form({ slug: "mcu", [field]: "true" })),
      /Authentication required/,
    );
  });

  test(`${field}: unknown collection and database failure`, async () => {
    const input = () => form({ slug: "mcu", [field]: "true" });
    reset({ "collection.findUnique": null });
    assert.deepEqual(await action(input()), {
      error: "Collection not found.",
    });

    const cause = new Error("db down");
    reset({
      "collection.findUnique": () => {
        throw cause;
      },
    });
    assert.deepEqual(await action(input()), { error: failure });
    assert.deepEqual(argsOf("captureException"), [[cause]]);
    assert.ok(!names().includes("revalidatePath"));
  });
}
