import { read } from "@/db";
import { change, readBody, writeRoute } from "@/lib/api";
import { getPostCard } from "@/lib/feed/queries";
import { revertPostInput } from "@/lib/posts/input";
import { revertPost } from "@/lib/posts/service";

export const POST = writeRoute<{ id: string }>(async (user, request, { id }) => {
  const input = await readBody(request, revertPostInput);
  await change(user, "post", (tx) => revertPost(tx, { postId: id, editorId: user.id, ...input }));
  return read((db) => getPostCard(db, id, user.id));
});
