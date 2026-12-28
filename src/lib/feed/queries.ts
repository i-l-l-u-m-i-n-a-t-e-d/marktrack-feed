// Reads for the feed. Each function sends exactly one query, because every round trip to the database is slow.
import { and, desc, eq, gt, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/db";
import { posts, user } from "@/db/schema";
import { REACTIONS, type ReactionKind } from "@/lib/reactions/catalog";
import type { FeedPage, FeedView, PostCard } from "@/types/feed";
import { encodeCursor, type Cursor } from "./cursor";

export const PAGE_SIZE = 20;

const author = alias(user, "author");
const editor = alias(user, "editor");
const remover = alias(user, "remover");

type ReactionRow = { kind: ReactionKind; current: number; earlier: number; mine: number | null };

function selectCards(db: Db, viewerId: string | null) {
  return db
    .select({
      id: posts.id,
      title: posts.title,
      bodyMarkdown: posts.bodyMarkdown,
      version: posts.currentVersion,
      createdAt: posts.createdAt,
      updatedAt: posts.updatedAt,
      coEditorCount: posts.coEditorCount,
      commentCount: posts.commentCount,
      source: posts.sourceAttribution,
      lastEditSummary: posts.lastEditSummary,
      lastDeltaAdded: posts.lastDeltaAdded,
      lastDeltaRemoved: posts.lastDeltaRemoved,
      lastEditedAt: posts.lastEditedAt,
      deletedAt: posts.deletedAt,
      deleteReason: posts.deleteReason,
      author: { id: author.id, username: author.username, name: author.name },
      editor: { id: editor.id, username: editor.username, name: editor.name },
      remover: { id: remover.id, username: remover.username, name: remover.name },
      coEditors: sql<PostCard["coEditors"]>`(
        select coalesce(json_agg(e order by e.edits desc, e.name), '[]'::json) from (
          select u.id, u.username, u.name, count(*)::int as edits
          from post_revisions r join "user" u on u.id = r.editor_id
          where r.post_id = "posts"."id" and r.editor_id <> "posts"."author_id"
          group by u.id order by edits desc, u.name limit 5
        ) e)`,
      reactions: sql<ReactionRow[]>`(
        select coalesce(json_agg(k), '[]'::json) from (
          select r.kind,
            (count(*) filter (where r.post_version = "posts"."current_version"))::int as current,
            (count(*) filter (where r.post_version < "posts"."current_version"))::int as earlier,
            max(r.post_version) filter (where r.user_id = ${viewerId ?? ""}) as mine
          from reactions r where r.post_id = "posts"."id" group by r.kind
        ) k)`,
    })
    .from(posts)
    .innerJoin(author, eq(author.id, posts.authorId))
    .leftJoin(editor, eq(editor.id, posts.lastEditorId))
    .leftJoin(remover, eq(remover.id, posts.deletedById))
    .$dynamic();
}

type CardRow = Awaited<ReturnType<typeof selectCards>>[number];

function toCard(row: CardRow): PostCard {
  return {
    id: row.id,
    title: row.title,
    bodyMarkdown: row.bodyMarkdown,
    version: row.version,
    author: row.author,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    coEditors: row.coEditors,
    coEditorCount: row.coEditorCount,
    lastEdit: row.editor && row.lastEditedAt
      ? { editor: row.editor, summary: row.lastEditSummary, added: row.lastDeltaAdded, removed: row.lastDeltaRemoved, at: row.lastEditedAt.toISOString() }
      : null,
    commentCount: row.commentCount,
    reactions: REACTIONS.map(({ kind }) => row.reactions.find((r) => r.kind === kind) ?? { kind, current: 0, earlier: 0, mine: null }),
    source: row.source,
    trashed: row.remover && row.deletedAt ? { by: row.remover, at: row.deletedAt.toISOString(), reason: row.deleteReason } : null,
  };
}

/** What each view contains and the date it is sorted by. All three have a matching partial index. */
const VIEWS: Record<FeedView, { filter: SQL; date: typeof posts.createdAt | typeof posts.updatedAt | typeof posts.deletedAt; dateOf: (row: CardRow) => Date }> = {
  feed: { filter: isNull(posts.deletedAt), date: posts.createdAt, dateOf: (r) => r.createdAt },
  "co-edited": { filter: and(isNull(posts.deletedAt), gt(posts.coEditorCount, 0))!, date: posts.updatedAt, dateOf: (r) => r.updatedAt },
  trash: { filter: isNotNull(posts.deletedAt), date: posts.deletedAt, dateOf: (r) => r.deletedAt! },
};

export async function getFeedPage(db: Db, input: { view: FeedView; query?: string; cursor?: Cursor | null; viewerId: string | null; limit?: number }): Promise<FeedPage> {
  const { filter, date, dateOf } = VIEWS[input.view];
  const limit = input.limit ?? PAGE_SIZE;
  const query = input.query?.trim();
  const rows = await selectCards(db, input.viewerId)
    .where(and(
      filter,
      query ? sql`${posts.searchVector} @@ websearch_to_tsquery('english', ${query})` : undefined,
      input.cursor ? sql`(${date}, ${posts.id}) < (${input.cursor.at.toISOString()}::timestamptz, ${input.cursor.id}::uuid)` : undefined,
    ))
    // One row more than needed answers "is there a next page" without counting.
    .orderBy(desc(date), desc(posts.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return { items: page.map(toCard), nextCursor: rows.length > limit && last ? encodeCursor({ at: dateOf(last), id: last.id }) : null };
}

/** One card, also when it is in Trash. */
export async function getPostCard(db: Db, postId: string, viewerId: string | null): Promise<PostCard | null> {
  const [row] = await selectCards(db, viewerId).where(eq(posts.id, postId));
  return row ? toCard(row) : null;
}
