#!/usr/bin/env node
// Usage: node scripts/with-target.mjs <local|preview|production> <command> [args...]
// Names the database a command talks to. Remote credentials sit in files that Next.js never reads by itself.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const FILES = { preview: ".env.preview-admin", production: ".env.prod-admin" };
const isLocal = (url) => ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
const stop = (message) => { console.error(`\n  ${message}\n`); process.exit(1); };

const [target, command, ...args] = process.argv.slice(2);
if (!command || !["local", ...Object.keys(FILES)].includes(target)) stop("Usage: with-target.mjs <local|preview|production> <command>");

const env = { ...process.env, PALIMPSEST_TARGET: target };
if (target === "local") {
  // Not secrets: this database only listens on 127.0.0.1 and disappears with its container.
  env.DATABASE_URL ??= "postgres://palimpsest:palimpsest@localhost:54329/palimpsest";
  env.BETTER_AUTH_SECRET ??= "local-only-secret-that-protects-nothing";
  if (!isLocal(env.DATABASE_URL)) stop("DATABASE_URL points at a remote database. Run `unset DATABASE_URL` first.");
} else {
  const file = FILES[target];
  if (!existsSync(file)) stop(`${file} is missing. Create it with: neon env pull --branch ${target}`);
  const values = parseEnv(readFileSync(file, "utf8"));
  if (values.NEON_BRANCH !== target) stop(`${file} holds the "${values.NEON_BRANCH}" branch, not "${target}".`);
  if (process.env.DATABASE_URL && process.env.DATABASE_URL !== values.DATABASE_URL) stop("The shell already has another DATABASE_URL. Run `unset DATABASE_URL` first.");
  Object.assign(env, values);
}

const child = spawn(command, args, { stdio: "inherit", env });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", (error) => stop(error.message));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
