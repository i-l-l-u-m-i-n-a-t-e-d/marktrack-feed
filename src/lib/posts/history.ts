// Reads for the Inspector. One query each.
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { postEvents, postRevisions, posts, user } from "@/db/schema";
import { DomainError } from "@/lib/errors";
import type { PostHistory, RecentEdit, TrashEvent, VersionInfo, VersionText } from "@/types/post";

const person = { id: user.id, username: user.username, name: user.name };

export async function getHistory(db: Db, postId: string): Promise<PostHistory> {
  const [versions, events] = await Promise.all([
    db.select({
      version: postRevisions.versionNumber, event: postRevisions.eventType, editor: person, at: postRevisions.createdAt,
      summary: postRevisions.editSummary, added: postRevisions.addedChars, removed: postRevisions.removedChars,
    }).from(postRevisions).innerJoin(user, eq(user.id, postRevisions.editorId)).where(eq(postRevisions.postId, postId)).orderBy(desc(postRevisions.versionNumber)),
    db.select({ type: postEvents.type, actor: person, reason: postEvents.reason, at: postEvents.createdAt })
      .from(postEvents).innerJoin(user, eq(user.id, postEvents.actorId)).where(eq(postEvents.postId, postId)).orderBy(desc(postEvents.createdAt)),
  ]);
  if (!versions.length) throw new DomainError(404, "POST_NOT_FOUND");
  return {
    versions: versions.map((v): VersionInfo => ({ ...v, at: v.at.toISOString() })),
    events: events.map((e): TrashEvent => ({ ...e, at: e.at.toISOString() })),
  };
}

export async function getVersion(db: Db, postId: string, version: number): Promise<VersionText> {
  const [row] = await db.select({ version: postRevisions.versionNumber, title: postRevisions.title, body: postRevisions.bodyMarkdown, editor: person })
    .from(postRevisions).innerJoin(user, eq(user.id, postRevisions.editorId)).where(and(eq(postRevisions.postId, postId), eq(postRevisions.versionNumber, version)));
  if (!row) throw new DomainError(422, "VERSION_NOT_FOUND");
  return row;
}

/** The last few edits anywhere, for the side column. Posts in Trash are left out. */
export async function getRecentEdits(db: Db, limit = 7): Promise<RecentEdit[]> {
  const rows = await db.select({
    postId: posts.id, title: posts.title, excerpt: sql<string>`left(${posts.bodyMarkdown}, 160)`, version: posts.currentVersion, editor: person, summary: posts.lastEditSummary, at: posts.lastEditedAt,
  }).from(posts).innerJoin(user, eq(user.id, posts.lastEditorId)).where(and(isNull(posts.deletedAt), gt(posts.currentVersion, 1))).orderBy(sql`${posts.lastEditedAt} desc nulls last`).limit(limit);
  return rows.map((r) => ({ ...r, at: r.at!.toISOString() }));
}
