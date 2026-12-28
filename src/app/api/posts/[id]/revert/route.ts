import { read } from "@/db";
import { quickChange, readBody, writeRoute } from "@/lib/api";
import { getPostCard } from "@/lib/feed/queries";
import { revertPostInput } from "@/lib/posts/input";
import { revertPost } from "@/lib/posts/service";

export const POST = writeRoute<{ id: string }>(async (user, request, { id }) => {
  const input = await readBody(request, revertPostInput);
  await quickChange(user, "post", (db) => revertPost(db, { postId: id, editorId: user.id, ...input }));
  return read((db) => getPostCard(db, id, user.id));
});
