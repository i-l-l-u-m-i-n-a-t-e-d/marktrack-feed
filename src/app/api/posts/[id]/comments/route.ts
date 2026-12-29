import { z } from "zod";
import { read } from "@/db";
import { change, readBody, readRoute, writeRoute } from "@/lib/api";
import { getComments } from "@/lib/comments/queries";
import { addComment } from "@/lib/comments/service";
import { commentBody, versionNumber } from "@/lib/posts/input";

const input = z.strictObject({ body: commentBody, parentId: z.uuid().nullable().default(null), postVersion: versionNumber });

export const GET = readRoute<{ id: string }>((_request, { id }) => read((db) => getComments(db, id)));

export const POST = writeRoute<{ id: string }>(async (user, request, { id }) => {
  const comment = await readBody(request, input);
  const row = await change(user, "comment", (tx) => addComment(tx, { postId: id, authorId: user.id, ...comment }));
  return { id: row.id };
}, 201);
