// Connections. Neon in the cloud, plain Postgres on localhost, one interface for both.
import { io } from "next/cache";
import { neon, Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import { isTransientDbError } from "./errors";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLocalUrl(url: string) {
  return LOCAL_HOSTS.has(new URL(url).hostname);
}

function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Locally, start commands through `npm run`, which sets it.");
  return url;
}

// Next reloads modules in development. Keeping clients on globalThis avoids a new pool per reload.
const cache = globalThis as typeof globalThis & { __palimpsestDb?: { url: string; db: Db } };

/** Stateless client for reads and single statements. It has no transactions on Neon. */
export function getDb(): Db {
  const url = databaseUrl();
  if (cache.__palimpsestDb?.url !== url) {
    const db = isLocalUrl(url)
      ? drizzlePg({ client: new pg.Pool({ connectionString: url, max: 10 }), schema })
      : drizzleHttp({ client: neon(url), schema });
    cache.__palimpsestDb = { url, db: db as unknown as Db };
  }
  return cache.__palimpsestDb.db;
}

/**
 * Runs `fn` with a client that supports transactions. On Neon that is a WebSocket pool,
 * which must not outlive the request, so it is opened and closed here.
 */
export async function withSessionDb<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const url = databaseUrl();
  if (isLocalUrl(url)) return fn(getDb());

  const pool = new NeonPool({ connectionString: url, max: 1 });
  // An idle socket may drop after the work is done. Without a listener that would crash the process.
  pool.on("error", () => {});
  try {
    // Connecting is the only step that is safe to repeat: nothing has been written yet.
    const client = await retryOnce(() => pool.connect());
    try {
      return await fn(drizzleWs({ client, schema }) as unknown as Db);
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

/** All writes go through here, so a post, its new version and its counters change together or not at all. */
export function withTransaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  return withSessionDb((db) => db.transaction((tx) => fn(tx as unknown as Db)));
}

/** For reads. The database sleeps when idle, and the first query after that can fail while it wakes up. */
export async function read<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  await io(); // pages prepared ahead of a click stop here instead of waking the database
  return retryOnce(() => fn(getDb()));
}

export async function retryOnce<T>(fn: () => Promise<T>, delayMs = 300): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (!isTransientDbError(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    return fn();
  }
}
