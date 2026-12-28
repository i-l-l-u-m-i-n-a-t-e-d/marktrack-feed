// Writes for posts, versions and Trash. Every function runs inside withTransaction().
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { diffStats } from "@/lib/diff/prose";
import { DomainError } from "@/lib/errors";
import { normalizeMarkdown } from "@/lib/markdown/policy";
import { getVersion } from "./history";

/** A transaction. Callers get one from withTransaction(). */
export type Tx = Db;

async function lockPost(tx: Tx, postId: string) {
  const [post] = await tx.select().from(s.posts).where(eq(s.posts.id, postId)).for("update");
  if (!post) throw new DomainError(404, "POST_NOT_FOUND");
  return post;
}

async function revision(tx: Tx, postId: string, version: number) {
  const [r] = await tx.select().from(s.postRevisions).where(and(eq(s.postRevisions.postId, postId), eq(s.postRevisions.versionNumber, version)));
  if (!r) throw new DomainError(422, "VERSION_NOT_FOUND");
  return r;
}

const clean = (title: string | null | undefined, body: string) => ({ title: title?.trim() || null, body: normalizeMarkdown(body) });

export async function createPost(tx: Tx, input: { authorId: string; title?: string | null; body: string }) {
  const { title, body } = clean(input.title, input.body);
  const [post] = await tx.insert(s.posts).values({ authorId: input.authorId, title, bodyMarkdown: body }).returning();
  await tx.insert(s.postRevisions).values({ postId: post.id, versionNumber: 1, eventType: "create", title, bodyMarkdown: body, editorId: input.authorId, addedChars: body.length, createdAt: post.createdAt });
  return post;
}

/** Every save is a new version. expectedVersion is the version the editor had on screen. */
export async function updatePost(tx: Tx, input: { postId: string; editorId: string; expectedVersion: number; title?: string | null; body: string; summary?: string | null }) {
  return writeVersion(tx, { ...input, event: "edit" });
}

/** Going back to an older version creates a new one; history is never erased. */
export async function revertPost(tx: Tx, input: { postId: string; editorId: string; expectedVersion: number; toVersion: number }) {
  const old = await revision(tx, input.postId, input.toVersion);
  return writeVersion(tx, { postId: input.postId, editorId: input.editorId, expectedVersion: input.expectedVersion, title: old.title, body: old.bodyMarkdown, summary: `Restored v${input.toVersion}`, event: "revert" });
}

async function writeVersion(tx: Tx, input: { postId: string; editorId: string; expectedVersion: number; title?: string | null; body: string; summary?: string | null; event: "edit" | "revert" }) {
  const post = await lockPost(tx, input.postId);
  if (post.deletedAt) throw new DomainError(409, "POST_IN_TRASH");
  if (post.currentVersion !== input.expectedVersion) {
    // One after the other: a transaction has a single connection.
    const base = await getVersion(tx, post.id, input.expectedVersion);
    const current = await getVersion(tx, post.id, post.currentVersion);
    throw new DomainError(409, "EDIT_CONFLICT", { base, current });
  }
  const { title, body } = clean(input.title, input.body);
  if (title === post.title && body === post.bodyMarkdown) return { post, changed: false };

  const now = new Date();
  const next = post.currentVersion + 1;
  const { added, removed } = diffStats(post.bodyMarkdown, body);
  const summary = input.summary?.trim() || null;
  await tx.insert(s.postRevisions).values({ postId: post.id, versionNumber: next, eventType: input.event, title, bodyMarkdown: body, editSummary: summary, editorId: input.editorId, addedChars: added, removedChars: removed, createdAt: now });
  const coEditorCount = sql`(select count(distinct r.editor_id) from post_revisions r where r.post_id = ${post.id} and r.editor_id <> ${post.authorId})`;
  const [saved] = await tx.update(s.posts).set({ title, bodyMarkdown: body, currentVersion: next, coEditorCount, lastEditorId: input.editorId, lastEditedAt: now, lastEditSummary: summary, lastDeltaAdded: added, lastDeltaRemoved: removed, updatedAt: now }).where(eq(s.posts.id, post.id)).returning();
  return { post: saved, changed: true };
}

/** Trash does not change the version number, so delete and undo never make reactions or comments look outdated. Safe to repeat. */
export async function trashPost(tx: Tx, input: { postId: string; actorId: string; reason?: string | null }) {
  const post = await lockPost(tx, input.postId);
  if (post.deletedAt) return post;
  const reason = input.reason?.trim() || null;
  await tx.insert(s.postEvents).values({ postId: post.id, type: "delete", actorId: input.actorId, reason });
  const [saved] = await tx.update(s.posts).set({ deletedAt: new Date(), deletedById: input.actorId, deleteReason: reason }).where(eq(s.posts.id, post.id)).returning();
  return saved;
}

export async function restorePost(tx: Tx, input: { postId: string; actorId: string }) {
  const post = await lockPost(tx, input.postId);
  if (!post.deletedAt) return post;
  await tx.insert(s.postEvents).values({ postId: post.id, type: "restore", actorId: input.actorId });
  const [saved] = await tx.update(s.posts).set({ deletedAt: null, deletedById: null, deleteReason: null }).where(eq(s.posts.id, post.id)).returning();
  return saved;
}
