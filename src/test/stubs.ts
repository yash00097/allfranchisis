// Stand-ins for the modules listed in register.mjs. Every side effect lands in
// `calls`, in order, so a test can assert what an action did and when.

type Call = [name: string, ...args: unknown[]];
type Responses = Record<string, unknown>;

export const calls: Call[] = [];
let responses: Responses = {};
let denied: string | null = null;

// `responses` maps a call name ("collection.findUnique") to its result, or to a
// function of the call's arguments. Unlisted calls resolve to undefined.
export function reset(next: Responses = {}) {
  calls.length = 0;
  responses = next;
  denied = null;
}

export function denyAccess(message: string) {
  denied = message;
}

export const names = () => calls.map(([name]) => name);
export const argsOf = (name: string) =>
  calls.filter((call) => call[0] === name).map(([, ...args]) => args);

function record(name: string, ...args: unknown[]) {
  calls.push([name, ...args]);
  const response = responses[name];
  return typeof response === "function" ? response(...args) : response;
}

function guard(name: string, result: unknown) {
  if (denied) throw new Error(denied);
  calls.push([name]);
  return result;
}

// @/lib/prisma
const client: unknown = new Proxy(
  {},
  {
    get(_, model: string) {
      if (model === "$transaction") {
        return async (work: unknown) => {
          calls.push(["$transaction"]);
          return typeof work === "function" ? work(client) : work;
        };
      }
      if (model === "$executeRaw") {
        return async (sql: TemplateStringsArray, ...values: unknown[]) =>
          record("$executeRaw", sql.join("?").replace(/\s+/g, " "), values);
      }
      return new Proxy(
        {},
        {
          get:
            (_target, method: string) =>
            async (...args: unknown[]) =>
              record(`${model}.${method}`, ...args),
        },
      );
    },
  },
);
export const getPrismaClient = () => client;

// @/generated/prisma/client
export const MediaType = { MOVIE: "MOVIE", TV: "TV" } as const;
class PrismaClientKnownRequestError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
export const Prisma = { PrismaClientKnownRequestError };

// @/lib/auth/*
export const requireCollectionManager = async () =>
  guard("requireCollectionManager", "clerk-manager");
export const requireCurrentUser = async () =>
  guard("requireCurrentUser", { id: "u1" });

// next/cache
export const revalidatePath = (...args: unknown[]) => {
  calls.push(["revalidatePath", ...args]);
};
export const revalidateTag = (...args: unknown[]) => {
  calls.push(["revalidateTag", ...args]);
};
export const unstable_cache = (read: unknown) => read;

// @sentry/nextjs
export const captureException = (error: unknown) => {
  calls.push(["captureException", error]);
};

// @/lib/tmdb
export const getMovieDetails = async (id: number) =>
  record("getMovieDetails", id);
export const getTvDetails = async (id: number) => record("getTvDetails", id);
export const searchTmdb = async (query: string, page: number) =>
  record("searchTmdb", query, page);
