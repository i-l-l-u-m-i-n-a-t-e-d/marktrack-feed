import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { comments, user } from "@/db/schema";
import type { CommentList } from "@/types/post";
import { buildCommentTree } from "./tree";

export async function getComments(db: Db, postId: string): Promise<CommentList> {
  const rows = await db.select({
    id: comments.id, parentId: comments.parentId, depth: comments.depth, createdAt: comments.createdAt, editedAt: comments.editedAt, isDeleted: comments.isDeleted,
    postVersionAtCreation: comments.postVersionAtCreation, bodyMarkdown: comments.bodyMarkdown, author: { id: user.id, username: user.username, name: user.name },
  }).from(comments).innerJoin(user, eq(user.id, comments.authorId)).where(eq(comments.postId, postId)).orderBy(asc(comments.createdAt), asc(comments.id));
  return {
    nodes: buildCommentTree(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), editedAt: r.editedAt?.toISOString() ?? null }))),
    count: rows.filter((r) => !r.isDeleted).length,
  };
}
