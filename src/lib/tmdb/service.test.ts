import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { getMovieDetails, getTvSeasonDetails, searchTmdb } from "./service.ts";

const UNREACHABLE =
  "Unable to reach TMDB. Check the server network connection and try again.";
const ok = async () => Response.json({ id: 1 });
const offline = async () => {
  throw new TypeError("fetch failed");
};

function respond(...responses: (() => Promise<Response>)[]) {
  return mock.method(globalThis, "fetch", () => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    return next();
  }).mock;
}

beforeEach(() => {
  process.env.TMDB_API_Read_Access_Token = "test-token";
});
afterEach(() => mock.restoreAll());

test("returns the parsed body and sends the bearer token", async () => {
  const fetch = respond(ok);
  assert.deepEqual(await getMovieDetails(1), { id: 1 });
  const [url, init] = fetch.calls[0].arguments;
  assert.equal(String(url), "https://api.themoviedb.org/3/movie/1");
  assert.deepEqual(init?.headers, { Authorization: "Bearer test-token" });
});

test("retries one network error, then reports TMDB as unreachable", async () => {
  const recovered = respond(offline, ok);
  assert.deepEqual(await getMovieDetails(1), { id: 1 });
  assert.equal(recovered.callCount(), 2);
  mock.restoreAll();

  const failed = respond(offline, offline);
  await assert.rejects(getMovieDetails(1), { message: UNREACHABLE });
  assert.equal(failed.callCount(), 2);
});

test("does not retry HTTP errors or timeouts", async () => {
  for (const [response, message] of [
    [
      async () => new Response(null, { status: 429 }),
      "TMDB rate limit reached. Please try again shortly.",
    ],
    [
      async () => new Response(null, { status: 404 }),
      "TMDB request failed with status 404.",
    ],
    [
      async () => {
        throw new DOMException("aborted", "AbortError");
      },
      "TMDB request timed out.",
    ],
  ] as const) {
    const fetch = respond(response);
    await assert.rejects(getMovieDetails(1), { message });
    assert.equal(fetch.callCount(), 1);
    mock.restoreAll();
  }
});

test("validates input before any request", () => {
  const fetch = respond();
  assert.throws(() => getMovieDetails(0), /positive integer/);
  assert.throws(() => getTvSeasonDetails(1, 201), /season number is invalid/);
  assert.throws(() => searchTmdb("a"), /2 to 100 characters/);
  assert.equal(fetch.callCount(), 0);
});
