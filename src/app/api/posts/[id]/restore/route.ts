import { read } from "@/db";
import { quickChange, writeRoute } from "@/lib/api";
import { getPostCard } from "@/lib/feed/queries";
import { restorePost } from "@/lib/posts/service";

export const POST = writeRoute<{ id: string }>(async (user, _request, { id }) => {
  await quickChange(user, "post", (db) => restorePost(db, { postId: id, actorId: user.id }));
  return read((db) => getPostCard(db, id, user.id));
});
