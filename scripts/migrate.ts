import { migrate } from "drizzle-orm/node-postgres/migrator";
import { appMeta } from "@/db/schema";
import { withScriptDb } from "./db";

await withScriptDb(async (db, target) => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  await db.insert(appMeta).values({ key: "environment", value: target }).onConflictDoNothing();
  console.log(`Migrations applied: ${target}`);
});
