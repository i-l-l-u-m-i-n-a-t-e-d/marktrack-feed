import { z } from "zod";
import { change, readBody, writeRoute } from "@/lib/api";
import { editComment, setCommentDeleted } from "@/lib/comments/service";
import { commentBody } from "@/lib/posts/input";

type Params = { id: string };

/** Posts belong to everyone, comments to their author: they are somebody's words in a conversation. */
export const PATCH = writeRoute<Params>(async (user, request, { id }) => {
  const { body } = await readBody(request, z.strictObject({ body: commentBody }));
  await change(user, "comment", (tx) => editComment(tx, { commentId: id, userId: user.id, body }));
  return { id };
});

export const DELETE = writeRoute<Params>(async (user, _request, { id }) => {
  await change(user, "comment", (tx) => setCommentDeleted(tx, { commentId: id, userId: user.id, deleted: true }));
  return { id };
});
