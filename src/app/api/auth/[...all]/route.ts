import { withSessionDb } from "@/db";
import { getAuth } from "@/lib/auth";
import { createAuth } from "@/lib/auth/factory";

/** Everything else Better Auth offers stays closed. The reasons are listed next to DISABLED_PATHS. */
const OPEN = new Set(["/api/auth/sign-in/email", "/api/auth/sign-up/email", "/api/auth/sign-out"]);

export async function POST(request: Request) {
  const { pathname } = new URL(request.url);
  if (!OPEN.has(pathname)) return notFound();
  if (pathname.endsWith("/sign-up/email")) {
    // User, password and session belong together, so sign-up gets a client that supports transactions.
    return withSessionDb((db) => createAuth(db, { transaction: true }).handler(request));
  }
  return getAuth().handler(request);
}

const notFound = () => Response.json({ error: { code: "NOT_FOUND", message: "Not found." } }, { status: 404 });
export { notFound as GET, notFound as PUT, notFound as PATCH, notFound as DELETE };
