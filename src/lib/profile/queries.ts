// Reads for a profile. They all start from the username, so they can run side by side.
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { comments, postRevisions, posts, user } from "@/db/schema";

export const PROFILE_TABS = ["posts", "edits", "comments"] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];
export const LIST_SIZE = 50;

export interface Person { id: string; name: string; username: string; bio: string | null; createdAt: Date; counts: Record<ProfileTab, number> }

export async function getPerson(db: Db, username: string): Promise<Person | null> {
  const [row] = await db.select({
    id: user.id, name: user.name, username: user.username, bio: user.bio, createdAt: user.createdAt,
    counts: sql<Record<ProfileTab, number>>`json_build_object(
      'posts', (select count(*) from posts p where p.author_id = "user"."id" and p.deleted_at is null),
      'edits', (select count(*) from post_revisions r join posts p on p.id = r.post_id where r.editor_id = "user"."id" and p.author_id <> "user"."id" and p.deleted_at is null),
      'comments', (select count(*) from comments c join posts p on p.id = c.post_id where c.author_id = "user"."id" and not c.is_deleted and p.deleted_at is null))`,
  }).from(user).where(eq(user.username, username));
  return row ?? null;
}

/** Saved versions and comments per day (UTC) over the last year. Days without either are left out. */
export async function getActivity(db: Db, username: string): Promise<{ day: string; edits: number; comments: number }[]> {
  const { rows } = await db.execute(sql`
    select day::text, sum(edits)::int as edits, sum(comments)::int as comments from (
      select (r.created_at at time zone 'UTC')::date as day, 1 as edits, 0 as comments from post_revisions r join "user" u on u.id = r.editor_id
        where u.username = ${username} and r.created_at > now() - interval '54 weeks'
      union all
      select (c.created_at at time zone 'UTC')::date, 0, 1 from comments c join "user" u on u.id = c.author_id
        where u.username = ${username} and not c.is_deleted and c.created_at > now() - interval '54 weeks'
    ) work group by day order by day`) as unknown as { rows: { day: string; edits: number; comments: number }[] };
  return rows;
}

const writer = alias(user, "writer");
const visible = isNull(posts.deletedAt);
const excerpt = (column: typeof posts.bodyMarkdown | typeof comments.bodyMarkdown) => sql<string>`left(${column}, 260)`;

export const listPosts = (db: Db, username: string) => db
  .select({ id: posts.id, title: posts.title, excerpt: excerpt(posts.bodyMarkdown), version: posts.currentVersion, comments: posts.commentCount, at: posts.createdAt })
  .from(posts).innerJoin(user, eq(user.id, posts.authorId)).where(and(eq(user.username, username), visible)).orderBy(desc(posts.createdAt)).limit(LIST_SIZE);

export const listEdits = (db: Db, username: string) => db
  .select({
    id: posts.id, title: posts.title, excerpt: excerpt(posts.bodyMarkdown), version: postRevisions.versionNumber, summary: postRevisions.editSummary, added: postRevisions.addedChars, removed: postRevisions.removedChars,
    at: postRevisions.createdAt, author: { id: writer.id, username: writer.username, name: writer.name },
  })
  .from(postRevisions).innerJoin(user, eq(user.id, postRevisions.editorId)).innerJoin(posts, eq(posts.id, postRevisions.postId)).innerJoin(writer, eq(writer.id, posts.authorId))
  .where(and(eq(user.username, username), ne(posts.authorId, user.id), visible)).orderBy(desc(postRevisions.createdAt)).limit(LIST_SIZE);

export const listComments = (db: Db, username: string) => db
  .select({ id: comments.id, postId: posts.id, title: posts.title, postExcerpt: excerpt(posts.bodyMarkdown), body: excerpt(comments.bodyMarkdown), at: comments.createdAt })
  .from(comments).innerJoin(user, eq(user.id, comments.authorId)).innerJoin(posts, eq(posts.id, comments.postId))
  .where(and(eq(user.username, username), eq(comments.isDeleted, false), visible)).orderBy(desc(comments.createdAt)).limit(LIST_SIZE);
