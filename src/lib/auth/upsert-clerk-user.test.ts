import assert from "node:assert/strict";
import { test } from "node:test";
import { clerkDisplayName } from "./upsert-clerk-user.ts";

test("clerkDisplayName prefers the full name, then username, then a fallback", () => {
  const name = (
    firstName: string | null,
    lastName: string | null,
    username: string | null,
  ) => clerkDisplayName({ firstName, lastName, username });
  assert.equal(name("Ada", "Lovelace", "ada"), "Ada Lovelace");
  assert.equal(name(null, "Lovelace", "ada"), "Lovelace");
  assert.equal(name(null, "", "ada"), "ada");
  assert.equal(name(null, null, null), "Clerk user");
});
