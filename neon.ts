import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Only Postgres. Accounts are handled by Better Auth inside the app.
  auth: false,
  // Next.js reads .env and .env.local by itself, so a remote database must never be written there.
  envFiles: (branch) => [branch.isDefault ? ".env.prod-admin" : ".env.preview-admin"],
  // The preview branch is permanent. Any other new branch is a throwaway and removes itself.
  branch: (branch) => (branch.isDefault || branch.exists || branch.name === "preview" ? {} : { ttl: "7d" }),
});
