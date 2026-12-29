import { DomainError } from "@/lib/errors";

interface PgErrorShape { code?: string; constraint?: string; message?: string; cause?: unknown }

/** Drizzle wraps the driver error, so the Postgres code can sit a few levels down. */
function* causes(error: unknown): Generator<PgErrorShape> {
  for (let e = error, depth = 0; e && typeof e === "object" && depth < 6; e = (e as PgErrorShape).cause, depth++) yield e as PgErrorShape;
}

export function pgError(error: unknown) {
  for (const e of causes(error)) if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) return { code: e.code, constraint: e.constraint };
  return null;
}

const NETWORK = new Set(["ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT"]);
const STARTING = new Set(["57P01", "57P03", "08000", "08003", "08006"]);

/** True only for failures of the connection itself, never for a rejected query. */
export function isTransientDbError(error: unknown) {
  for (const e of causes(error)) {
    if (e.code && (NETWORK.has(e.code) || STARTING.has(e.code))) return true;
    if (/fetch failed|connection terminated|couldn't connect to compute|HTTP status 50[234]/i.test(e.message ?? "")) return true;
  }
  return false;
}

/** Turns constraint violations that a user can cause into readable errors. Anything else stays unexpected. */
export function mapDbError(error: unknown): DomainError | null {
  const e = pgError(error);
  if (!e) return null;
  if (e.code === "23503" && /_version_fk$/.test(e.constraint ?? "")) return new DomainError(422, "VERSION_NOT_FOUND");
  if (e.code === "23503") return new DomainError(404, "NOT_FOUND");
  if (e.code === "40001" || e.code === "40P01") return new DomainError(409, "TRY_AGAIN");
  return null;
}
