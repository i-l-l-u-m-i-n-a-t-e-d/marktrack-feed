import "server-only";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { retryOnce } from "@/db";
import { DomainError } from "@/lib/errors";
import { getAuth } from ".";
import { SESSION_COOKIE } from "./cookie";
import { loginHref } from "./return-to";
import type { CurrentUser } from "./types";

/** The signed-in person or null. Read once per request, always from the database. */
export const getSession = cache(async (): Promise<CurrentUser | null> => {
  const requestHeaders = await headers();
  // Guests are most visitors. Without a cookie there is nothing to look up.
  if (!requestHeaders.get("cookie")?.includes(SESSION_COOKIE)) return null;
  await io(); // pages prepared ahead of a click stop here instead of waking the database
  const result = await retryOnce(() => getAuth().api.getSession({ headers: requestHeaders }));
  if (!result?.user.username) return null;
  const { id, username, name, createdAt } = result.user;
  return { id, username, name, createdAt };
});

/** For writes. Throws 401, never redirects. */
export async function requireSession(): Promise<CurrentUser> {
  const user = await getSession();
  if (!user) throw new DomainError(401, "UNAUTHORIZED");
  return user;
}

/** For pages. Sends guests to log in and back. */
export async function requirePageSession(returnTo: string): Promise<CurrentUser> {
  return (await getSession()) ?? redirect(loginHref(returnTo));
}
