// Writes for posts, versions and Trash. Each change is one SQL statement: the post and its history change together or
// not at all, and the WHERE clause decides who came first. One statement also means one trip to a distant database.
import { and, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { diffStats } from "@/lib/diff/prose";
import { DomainError } from "@/lib/errors";
import { normalizeMarkdown } from "@/lib/markdown/policy";
import { getVersion } from "./history";

type Post = typeof s.posts.$inferSelect;

export async function findPost(db: Db, postId: string): Promise<Post> {
  const [post] = await db.select().from(s.posts).where(eq(s.posts.id, postId));
  if (!post) throw new DomainError(404, "POST_NOT_FOUND");
  return post;
}

const clean = (title: string | null | undefined, body: string) => ({ title: title?.trim() || null, body: normalizeMarkdown(body) });

/** Changes the post and writes it down in the same statement. `log` reads from "saved", so no change means no entry. */
async function changePost(db: Db, id: string, unchangedSince: SQL, set: Record<string, unknown>, log: SQL): Promise<Post | undefined> {
  const saved = db.$with("saved").as(db.update(s.posts).set(set).where(and(eq(s.posts.id, id), unchangedSince)).returning());
  const logged = db.$with("logged", {}).as(log);
  const [post] = await db.with(saved, logged).select().from(saved);
  return post;
}

export async function createPost(db: Db, input: { authorId: string; title?: string | null; body: string }): Promise<Post> {
  const { title, body } = clean(input.title, input.body);
  const saved = db.$with("saved").as(db.insert(s.posts).values({ authorId: input.authorId, title, bodyMarkdown: body }).returning());
  const logged = db.$with("logged", {}).as(sql`
    insert into post_revisions (post_id, version_number, event_type, title, body_markdown, editor_id, added_chars, created_at)
    select id, 1, 'create'::post_revision_event, title, body_markdown, author_id, ${body.length}::int, created_at from saved returning id`);
  const [post] = await db.with(saved, logged).select().from(saved);
  return post;
}

interface NewVersion { postId: string; editorId: string; expectedVersion: number; title?: string | null; body: string; summary?: string | null }

/** Every save is a new version. expectedVersion is the version the editor had on screen. */
export async function updatePost(db: Db, input: NewVersion, post?: Post) {
  return writeVersion(db, "edit", input, post ?? await findPost(db, input.postId));
}

/** Going back to an older version creates a new one; history is never erased. */
export async function revertPost(db: Db, input: { postId: string; editorId: string; expectedVersion: number; toVersion: number }) {
  const [post, old] = await Promise.all([findPost(db, input.postId), getVersion(db, input.postId, input.toVersion)]);
  return writeVersion(db, "revert", { ...input, title: old.title, body: old.body, summary: `Restored v${input.toVersion}` }, post);
}

async function writeVersion(db: Db, event: "edit" | "revert", input: NewVersion, post: Post): Promise<{ post: Post; changed: boolean }> {
  if (post.deletedAt) throw new DomainError(409, "POST_IN_TRASH");
  if (post.currentVersion !== input.expectedVersion) {
    const [base, current] = await Promise.all([getVersion(db, post.id, input.expectedVersion), getVersion(db, post.id, post.currentVersion)]);
    throw new DomainError(409, "EDIT_CONFLICT", { base, current });
  }
  const { title, body } = clean(input.title, input.body);
  if (title === post.title && body === post.bodyMarkdown) return { post, changed: false };

  const now = new Date();
  const { added, removed } = diffStats(post.bodyMarkdown, body);
  const summary = input.summary?.trim() || null;
  const coEditorCount = sql`(select count(distinct e.id) from (select editor_id as id from post_revisions where post_id = ${post.id} union all select ${input.editorId}::text) e where e.id <> ${post.authorId})`;
  const saved = await changePost(db, post.id, and(eq(s.posts.currentVersion, input.expectedVersion), isNull(s.posts.deletedAt))!,
    { title, bodyMarkdown: body, currentVersion: input.expectedVersion + 1, coEditorCount, lastEditorId: input.editorId, lastEditedAt: now, lastEditSummary: summary, lastDeltaAdded: added, lastDeltaRemoved: removed, updatedAt: now },
    sql`insert into post_revisions (post_id, version_number, event_type, title, body_markdown, edit_summary, editor_id, added_chars, removed_chars, created_at)
      select id, current_version, ${event}::post_revision_event, title, body_markdown, last_edit_summary, last_editor_id, last_delta_added, last_delta_removed, last_edited_at from saved returning id`);
  // Someone saved or deleted the post between the read and the write. Look again and say what happened.
  return saved ? { post: saved, changed: true } : writeVersion(db, event, input, await findPost(db, post.id));
}

/** Trash does not change the version number, so delete and undo never make reactions or comments look outdated. Safe to repeat. */
export async function trashPost(db: Db, input: { postId: string; actorId: string; reason?: string | null }): Promise<Post> {
  const saved = await changePost(db, input.postId, isNull(s.posts.deletedAt),
    { deletedAt: new Date(), deletedById: input.actorId, deleteReason: input.reason?.trim() || null },
    sql`insert into post_events (post_id, type, actor_id, reason) select id, 'delete'::post_event_type, deleted_by_id, delete_reason from saved returning id`);
  return saved ?? findPost(db, input.postId);
}

export async function restorePost(db: Db, input: { postId: string; actorId: string }): Promise<Post> {
  const saved = await changePost(db, input.postId, isNotNull(s.posts.deletedAt),
    { deletedAt: null, deletedById: null, deleteReason: null },
    sql`insert into post_events (post_id, type, actor_id) select id, 'restore'::post_event_type, ${input.actorId}::text from saved returning id`);
  return saved ?? findPost(db, input.postId);
}
