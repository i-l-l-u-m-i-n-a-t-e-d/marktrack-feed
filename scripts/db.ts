// Direct connection for command line scripts. One client, plain TCP, closed at the end.
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "@/db/schema";

export type ScriptDb = NodePgDatabase<typeof schema>;

export async function withScriptDb<T>(fn: (db: ScriptDb, target: string) => Promise<T>): Promise<T> {
  const target = process.env.PALIMPSEST_TARGET;
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!target || !url) throw new Error("Start this script through scripts/with-target.mjs.");
  const client = new pg.Client({ connectionString: url.replace("sslmode=require", "sslmode=verify-full") });
  await client.connect();
  try {
    const db = drizzle({ client, schema });
    await assertEnvironment(db, target);
    return await fn(db, target);
  } finally {
    await client.end();
  }
}

/** The database remembers which environment it is, so swapped credentials are caught before anything is written. */
async function assertEnvironment(db: ScriptDb, target: string) {
  const { rows } = await db.execute<{ found: string | null }>(sql`select to_regclass('public.app_meta')::text as found`);
  if (!rows[0].found) return;
  const [row] = await db.select().from(schema.appMeta).where(sql`${schema.appMeta.key} = 'environment'`);
  if (row && row.value !== target) throw new Error(`This database is "${row.value}", but the target is "${target}". Nothing was changed.`);
}
