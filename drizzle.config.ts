import { defineConfig } from "drizzle-kit";

// Only `drizzle-kit generate` is used. Migrations run through scripts/migrate.ts.
export default defineConfig({ schema: "./src/db/schema/index.ts", out: "./drizzle", dialect: "postgresql", strict: true, verbose: true });
