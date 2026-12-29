import { z } from "zod";
import { read } from "@/db";
import { readRoute } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { DomainError } from "@/lib/errors";
import { decodeCursor } from "@/lib/feed/cursor";
import { getFeedPage } from "@/lib/feed/queries";
import { FEED_VIEWS } from "@/types/feed";

const params = z.object({ view: z.enum(FEED_VIEWS).default("feed"), q: z.string().max(200).default(""), cursor: z.string().max(200).optional() });

export const GET = readRoute(async (request) => {
  const { view, q, cursor } = params.parse(Object.fromEntries(new URL(request.url).searchParams));
  const position = cursor ? decodeCursor(cursor) : null;
  if (cursor && !position) throw new DomainError(422, "INVALID_INPUT");
  const viewer = await getSession();
  return read((db) => getFeedPage(db, { view, query: q, cursor: position, viewerId: viewer?.id ?? null }));
});
