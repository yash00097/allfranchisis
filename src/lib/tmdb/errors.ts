import { ExpectedError } from "@/lib/expected-error";

/** TMDB is down, slow or misconfigured: safe to show, and worth reporting. */
export class TmdbError extends ExpectedError {}
