import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { createAuth, DISABLED_PATHS } from "@/lib/auth/factory";
import { safeReturnTo } from "@/lib/auth/return-to";

process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
const db = drizzle({ client: new PGlite(), schema: s });
const auth = createAuth(db as unknown as Db, { transaction: true });
const signUp = (username: string) => auth.handler(new Request("http://localhost:3000/api/auth/sign-up/email", {
  method: "POST",
  headers: { "Content-Type": "application/json", Origin: "http://localhost:3000", "user-agent": "secret-browser", "x-nf-client-connection-ip": "203.0.113.7" },
  body: JSON.stringify({ name: "Ann", username, email: `${username}@example.test`, password: "correct-horse-battery" }),
}));

beforeAll(() => migrate(db, { migrationsFolder: "./drizzle" }));

describe("accounts", () => {
  it("a sign-up that fails halfway leaves nothing behind", async () => {
    await db.execute(sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'boom'; end $$`);
    await db.execute(sql`create trigger refuse_session before insert on "session" for each row execute function refuse()`);
    expect((await signUp("halfway")).status).toBeGreaterThanOrEqual(400);
    await db.execute(sql`drop trigger refuse_session on "session"`);
    expect(await db.select().from(s.user)).toEqual([]);
    expect(await db.select().from(s.account)).toEqual([]);
    expect((await signUp("halfway")).status).toBe(200);
  });
  it("keeps no address or browser of the person who signed in", async () => {
    const [session] = await db.select().from(s.session);
    expect(session).toMatchObject({ ipAddress: null, userAgent: null });
  });
  it("every account route is either one of the three we use or disabled", () => {
    const open = ["/sign-in/email", "/sign-up/email", "/sign-out", "/ok", "/error"];
    // Routes with a parameter cannot be listed in disabledPaths. The route handler blocks them, see auth-api.spec.ts.
    const parametrised = /\/:/;
    const paths = Object.values(auth.api).map((endpoint) => (endpoint as { path?: string }).path).filter((path): path is string => !!path);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths.filter((path) => !open.includes(path) && !parametrised.test(path) && !DISABLED_PATHS.includes(path))).toEqual([]);
  });
  it("returns only to pages of this site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/%2Fevil.com", "https://evil.com", "javascript:alert(1)", "", null, "/\n/evil.com"]) expect(safeReturnTo(bad)).toBe("/");
    expect(safeReturnTo("/?post=1&tab=history")).toBe("/?post=1&tab=history");
  });
});
