import "server-only";
import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";
import { getDb, read, withTransaction, type Db } from "@/db";
import { mapDbError } from "@/db/errors";
import { appOrigins } from "@/lib/auth/origins";
import { requireSession } from "@/lib/auth/session";
import type { CurrentUser } from "@/lib/auth/types";
import { DomainError } from "@/lib/errors";

const MAX_BYTES = 100_000;

const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "Log in to continue.",
  FORBIDDEN: "This request came from another site.",
  NOT_YOUR_COMMENT: "Only the author can change this comment.",
  NOT_FOUND: "Not found.",
  POST_NOT_FOUND: "This post does not exist.",
  COMMENT_NOT_FOUND: "This comment does not exist.",
  COMMENT_DELETED: "This comment was deleted.",
  VERSION_NOT_FOUND: "This version does not exist.",
  POST_IN_TRASH: "This post is in Trash. Restore it first.",
  EDIT_CONFLICT: "Someone saved a newer version while you were editing.",
  TRY_AGAIN: "Two changes happened at the same moment. Try again.",
  INVALID_INPUT: "Check the highlighted fields.",
  TOO_LARGE: "This text is too long.",
  RATE_LIMITED: "You are doing this very often. Try again in a few minutes.",
  SERVER_ERROR: "Something went wrong on our side. Nothing was saved.",
};

export interface ApiErrorBody { error: { code: string; message: string; data?: unknown } }

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function failure(status: number, code: string, data?: unknown) {
  return json({ error: { code, message: MESSAGES[code] ?? MESSAGES.SERVER_ERROR, ...(data === undefined ? {} : { data }) } } satisfies ApiErrorBody, status);
}

function toResponse(error: unknown, request: Request) {
  if (request.signal.aborted) return new Response(null, { status: 499 }); // the visitor left, nobody reads the answer
  if (error instanceof z.ZodError) {
    const issues = error.issues.map((issue) => ({ field: issue.path.join("."), code: issue.message, line: issue.code === "custom" ? issue.params?.line ?? null : null }));
    return failure(422, "INVALID_INPUT", { issues });
  }
  const known = error instanceof DomainError ? error : mapDbError(error);
  if (known) return failure(known.status, known.code, known.data);
  console.error("Unexpected API error", error);
  return failure(500, "SERVER_ERROR");
}

type Params<P> = { params: Promise<P> };

/** Ids come from the address, so a malformed one is simply a post that does not exist. */
function checkId(params: object) {
  if ("id" in params && !z.uuid().safeParse(params.id).success) throw new DomainError(404, "NOT_FOUND");
}

/** A public read. */
export function readRoute<P extends object = object>(handler: (request: Request, params: P) => Promise<unknown>) {
  return async (request: Request, context: Params<P>) => {
    await connection(); // never prerendered during a build, which has no database
    try {
      const params = (await context.params) ?? ({} as P);
      checkId(params);
      return json(await handler(request, params));
    } catch (error) {
      return toResponse(error, request);
    }
  };
}

/** A change made by a signed-in person: same-origin request, session, then the handler. */
export function writeRoute<P extends object = object>(handler: (user: CurrentUser, request: Request, params: P) => Promise<unknown>, status = 200) {
  return async (request: Request, context: Params<P>) => {
    try {
      const params = (await context.params) ?? ({} as P);
      if (!appOrigins().includes(request.headers.get("origin") ?? "")) throw new DomainError(403, "FORBIDDEN");
      const user = await requireSession();
      checkId(params);
      return json(await handler(user, request, params), status);
    } catch (error) {
      return toResponse(error, request);
    }
  };
}

export async function readBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  const text = await request.text();
  if (text.length > MAX_BYTES) throw new DomainError(422, "TOO_LARGE");
  let value: unknown = {};
  try {
    if (text) value = JSON.parse(text);
  } catch {
    throw new DomainError(422, "INVALID_INPUT");
  }
  return schema.parse(value);
}

const BUDGETS = { post: 20, comment: 30, reaction: 120 } as const;
const BUDGET_WINDOW_MS = 10 * 60_000;

/** Counts writes per person in one statement. The row keeps the start of the current window. */
async function spend(userId: string, kind: keyof typeof BUDGETS) {
  const now = Date.now();
  const expired = sql`rate_limit.last_request < ${now - BUDGET_WINDOW_MS}`;
  const { rows } = (await getDb().execute(sql`
    insert into rate_limit (id, key, count, last_request) values (${crypto.randomUUID()}, ${`write:${kind}:${userId}`}, 1, ${now})
    on conflict (key) do update set
      count = case when ${expired} then 1 else rate_limit.count + 1 end,
      last_request = case when ${expired} then ${now} else rate_limit.last_request end
    returning count`)) as unknown as { rows: { count: number }[] };
  if (rows[0].count > BUDGETS[kind]) throw new DomainError(429, "RATE_LIMITED");
}

/**
 * Runs a change in one transaction. The budget is counted while the connection opens, which costs no
 * extra time, and nothing in `fn` starts before it is known to be free.
 */
export function change<T>(user: CurrentUser, kind: keyof typeof BUDGETS, fn: (tx: Db) => Promise<T>): Promise<T> {
  const budget = spend(user.id, kind);
  budget.catch(() => {}); // reported inside the transaction, or not at all when connecting fails first
  return withTransaction(async (tx) => {
    await budget;
    return fn(tx);
  });
}

/** The same for a change that is one statement. What it needs to know first is read while the budget is counted. */
export async function quickChange<T, Known = undefined>(user: CurrentUser, kind: keyof typeof BUDGETS, write: (db: Db, known: NoInfer<Known>) => Promise<T>, look?: (db: Db) => Promise<Known>): Promise<T> {
  const [known] = await Promise.all([look ? read(look) : undefined, spend(user.id, kind)]);
  return write(getDb(), known as Known);
}
