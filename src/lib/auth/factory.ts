import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { username } from "better-auth/plugins/username";
import type { Db } from "@/db";
import * as schema from "@/db/schema";
import { appOrigins } from "./origins";
import { isReservedUsername } from "./reserved-usernames";

/**
 * The demo password is public, so every account route is reachable by strangers. The route handler lets
 * through three paths; this list is the second lock in case that one is ever loosened.
 */
export const DISABLED_PATHS = [
  // Would show sessions of other people using the same account: address, browser and token.
  "/list-sessions", "/get-session", "/update-session",
  // Would sign those people out.
  "/revoke-session", "/revoke-sessions", "/revoke-other-sessions",
  // Would change the account or lock it.
  "/change-password", "/change-email", "/update-user", "/delete-user", "/delete-user/callback",
  "/request-password-reset", "/reset-password", "/verify-password",
  // Linked accounts and tokens.
  "/list-accounts", "/account-info", "/link-social", "/unlink-account", "/get-access-token", "/refresh-token",
  // Unused entrances. Some would also bypass the sign-in limit.
  "/sign-in/username", "/sign-in/social", "/is-username-available", "/send-verification-email", "/verify-email",
];

const USERNAME = /^[a-zA-Z0-9_]{3,24}$/;

export function createAuth(db: Db, options: { transaction: boolean; autoSignIn?: boolean }) {
  const origins = appOrigins();
  const secure = origins.length > 0 && origins.every((origin) => origin.startsWith("https://"));

  return betterAuth({
    appName: "Palimpsest",
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: {
      allowedHosts: origins.map((origin) => new URL(origin).host),
      protocol: secure ? "https" : "http",
      fallback: origins[0],
    },
    trustedOrigins: origins,
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: options.transaction }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: options.autoSignIn ?? true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: { additionalFields: { bio: { type: "string", required: false, input: false } } },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    // Kept in the database, because serverless instances do not share memory. Only requests that go
    // through /api/auth are counted, so forms must call that route and never auth.api directly.
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: { "/sign-in/email": { window: 60, max: 10 }, "/sign-up/email": { window: 600, max: 5 } },
    },
    disabledPaths: DISABLED_PATHS,
    databaseHooks: {
      user: {
        create: {
          // Sign-up accepts any known field, so nothing here may rely on the form.
          before: async (user) => {
            if (!("username" in user) || typeof user.username !== "string") throw new APIError("BAD_REQUEST", { code: "USERNAME_REQUIRED", message: "Choose a username." });
            const name = user.name.replace(/\s+/g, " ").trim().slice(0, 60) || user.username;
            return { data: { ...user, name, image: null } };
          },
        },
      },
      // Shared demo accounts: keep no trace of who else is signed in.
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
    },
    advanced: {
      useSecureCookies: secure,
      cookiePrefix: "palimpsest",
      // Set by Netlify itself and not forgeable by the visitor, unlike x-forwarded-for.
      ipAddress: { ipAddressHeaders: ["x-nf-client-connection-ip"] },
      // One query for session and user instead of two. The database is an ocean away from the server.
      database: { joins: true },
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 24,
        displayUsername: false,
        usernameValidator: (value) => USERNAME.test(value) && !isReservedUsername(value),
      }),
    ],
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
