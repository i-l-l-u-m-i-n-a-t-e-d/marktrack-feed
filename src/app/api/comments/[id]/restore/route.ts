import { change, writeRoute } from "@/lib/api";
import { setCommentDeleted } from "@/lib/comments/service";

/** Undo for a deleted comment. */
export const POST = writeRoute<{ id: string }>(async (user, _request, { id }) => {
  await change(user, "comment", (tx) => setCommentDeleted(tx, { commentId: id, userId: user.id, deleted: false }));
  return { id };
});
