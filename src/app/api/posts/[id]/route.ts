import { read, type Db } from "@/db";
import { quickChange, readBody, readRoute, writeRoute } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { DomainError } from "@/lib/errors";
import { getPostCard } from "@/lib/feed/queries";
import { trashPostInput, updatePostInput } from "@/lib/posts/input";
import { findPost, trashPost, updatePost } from "@/lib/posts/service";

type Params = { id: string };

export const GET = readRoute<Params>(async (_request, { id }) => {
  const viewer = await getSession();
  const card = await read((db) => getPostCard(db, id, viewer?.id ?? null));
  if (!card) throw new DomainError(404, "POST_NOT_FOUND");
  return card;
});

/** Anyone signed in may edit any post. That is the point of the product, so there is no ownership check. */
export const PATCH = writeRoute<Params>(async (user, request, { id }) => {
  const input = await readBody(request, updatePostInput);
  await quickChange(user, "post", (db, post) => updatePost(db, { postId: id, editorId: user.id, ...input }, post), (db: Db) => findPost(db, id));
  return read((db) => getPostCard(db, id, user.id));
});

export const DELETE = writeRoute<Params>(async (user, request, { id }) => {
  const { reason } = await readBody(request, trashPostInput);
  await quickChange(user, "post", (db) => trashPost(db, { postId: id, actorId: user.id, reason }));
  return read((db) => getPostCard(db, id, user.id));
});
