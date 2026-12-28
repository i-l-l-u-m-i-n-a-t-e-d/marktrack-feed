import { read } from "@/db";
import { change, writeRoute } from "@/lib/api";
import { getPostCard } from "@/lib/feed/queries";
import { restorePost } from "@/lib/posts/service";

export const POST = writeRoute<{ id: string }>(async (user, _request, { id }) => {
  await change(user, "post", (tx) => restorePost(tx, { postId: id, actorId: user.id }));
  return read((db) => getPostCard(db, id, user.id));
});
