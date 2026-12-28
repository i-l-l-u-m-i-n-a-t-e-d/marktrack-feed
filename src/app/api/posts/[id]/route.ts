import { read } from "@/db";
import { change, readBody, readRoute, writeRoute } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { DomainError } from "@/lib/errors";
import { getPostCard } from "@/lib/feed/queries";
import { trashPostInput, updatePostInput } from "@/lib/posts/input";
import { trashPost, updatePost } from "@/lib/posts/service";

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
  await change(user, "post", (tx) => updatePost(tx, { postId: id, editorId: user.id, ...input }));
  return read((db) => getPostCard(db, id, user.id));
});

export const DELETE = writeRoute<Params>(async (user, request, { id }) => {
  const { reason } = await readBody(request, trashPostInput);
  await change(user, "post", (tx) => trashPost(tx, { postId: id, actorId: user.id, reason }));
  return read((db) => getPostCard(db, id, user.id));
});
