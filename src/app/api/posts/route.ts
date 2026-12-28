import { read } from "@/db";
import { quickChange, readBody, writeRoute } from "@/lib/api";
import { getPostCard } from "@/lib/feed/queries";
import { createPostInput } from "@/lib/posts/input";
import { createPost } from "@/lib/posts/service";

export const POST = writeRoute(async (user, request) => {
  const input = await readBody(request, createPostInput);
  const post = await quickChange(user, "post", (db) => createPost(db, { authorId: user.id, ...input }));
  return read((db) => getPostCard(db, post.id, user.id));
}, 201);
