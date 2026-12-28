// Writes for comments. Every function runs inside withTransaction().
import { and, eq, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { normalizeMarkdown } from "@/lib/markdown/policy";
import { DomainError } from "@/lib/errors";
import type { Tx } from "@/lib/posts/service";
import { placeReply } from "./tree";

const bump = (tx: Tx, postId: string, by: 1 | -1) => tx.update(s.posts).set({ commentCount: sql`${s.posts.commentCount} + ${by}` }).where(eq(s.posts.id, postId));

/** postVersion is the post version the commenter had on screen, not the newest one in the database. */
export async function addComment(tx: Tx, input: { postId: string; parentId?: string | null; authorId: string; body: string; postVersion: number }) {
  const [post] = await tx.select({ deletedAt: s.posts.deletedAt }).from(s.posts).where(eq(s.posts.id, input.postId)).for("update");
  if (!post) throw new DomainError(404, "POST_NOT_FOUND");
  if (post.deletedAt) throw new DomainError(409, "POST_IN_TRASH");
  let place: { parentId: string | null; depth: number } = { parentId: null, depth: 0 };
  if (input.parentId) {
    const [parent] = await tx.select().from(s.comments).where(and(eq(s.comments.id, input.parentId), eq(s.comments.postId, input.postId)));
    if (!parent) throw new DomainError(404, "COMMENT_NOT_FOUND");
    if (parent.isDeleted) throw new DomainError(409, "COMMENT_DELETED");
    place = placeReply(parent);
  }
  const [row] = await tx.insert(s.comments).values({ postId: input.postId, parentId: place.parentId, depth: place.depth, authorId: input.authorId, bodyMarkdown: normalizeMarkdown(input.body), postVersionAtCreation: input.postVersion }).returning();
  await bump(tx, input.postId, 1);
  return row;
}

async function own(tx: Tx, commentId: string, userId: string) {
  const [c] = await tx.select().from(s.comments).where(eq(s.comments.id, commentId)).for("update");
  if (!c) throw new DomainError(404, "COMMENT_NOT_FOUND");
  if (c.authorId !== userId) throw new DomainError(403, "NOT_YOUR_COMMENT");
  return c;
}

export async function editComment(tx: Tx, input: { commentId: string; userId: string; body: string }) {
  const c = await own(tx, input.commentId, input.userId);
  if (c.isDeleted) throw new DomainError(409, "COMMENT_DELETED");
  const [row] = await tx.update(s.comments).set({ bodyMarkdown: normalizeMarkdown(input.body), editedAt: new Date() }).where(eq(s.comments.id, c.id)).returning();
  return row;
}

/** deleted: true removes, false undoes the removal. Safe to repeat. */
export async function setCommentDeleted(tx: Tx, input: { commentId: string; userId: string; deleted: boolean }) {
  const c = await own(tx, input.commentId, input.userId);
  if (c.isDeleted === input.deleted) return c;
  const [row] = await tx.update(s.comments).set({ isDeleted: input.deleted }).where(eq(s.comments.id, c.id)).returning();
  await bump(tx, c.postId, input.deleted ? -1 : 1);
  return row;
}
