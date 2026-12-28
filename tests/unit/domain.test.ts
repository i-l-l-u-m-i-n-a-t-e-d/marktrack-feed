import { PGlite } from "@electric-sql/pglite";
import { asc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { addComment, editComment, setCommentDeleted } from "@/lib/comments/service";
import { buildCommentTree, type CommentNode } from "@/lib/comments/tree";
import { createPost, restorePost, revertPost, trashPost, updatePost } from "@/lib/posts/service";

const db = drizzle({ client: new PGlite(), schema: s });
const tx = <T,>(f: (t: Db) => Promise<T>) => db.transaction((t) => f(t as unknown as Db));
const code = (p: Promise<unknown>) => p.then(() => "OK", (e) => e.code ?? e.cause?.code);

beforeAll(() => migrate(db, { migrationsFolder: "./drizzle" }));
beforeEach(async () => {
  await db.execute(sql`truncate "user" cascade`);
  await db.insert(s.user).values([["a", "hannah_greer"], ["b", "david_okafor"], ["c", "owen_gallagher"]].map(([id, u]) => ({ id, name: u, username: u, email: `${u}@palimpsest.local` })));
});
const seed = () => tx((t) => createPost(t, { authorId: "a", title: "Tap water", body: "Restaurants must serve tap water." }));

describe("posts and versions", () => {
  it("anyone can edit someone else's post, and the change is signed", async () => {
    const p = await seed();
    const { post } = await tx((t) => updatePost(t, { postId: p.id, editorId: "b", expectedVersion: 1, title: "Tap water", body: "Restaurants in England must serve free tap water.", summary: "Named the country" }));
    expect(post).toMatchObject({ currentVersion: 2, coEditorCount: 1, lastEditorId: "b", lastEditSummary: "Named the country" });
    expect(post.lastDeltaAdded).toBeGreaterThan(0);
    expect(await db.select({ v: s.postRevisions.versionNumber, e: s.postRevisions.editorId, k: s.postRevisions.eventType }).from(s.postRevisions).orderBy(asc(s.postRevisions.versionNumber))).toEqual([{ v: 1, e: "a", k: "create" }, { v: 2, e: "b", k: "edit" }]);
  });
  it("second save from the same version gets a conflict with both texts, and nothing is lost", async () => {
    const p = await seed();
    await tx((t) => updatePost(t, { postId: p.id, editorId: "b", expectedVersion: 1, body: "From B" }));
    const err = await tx((t) => updatePost(t, { postId: p.id, editorId: "c", expectedVersion: 1, body: "From C" })).catch((e) => e);
    expect(err).toMatchObject({ status: 409, code: "EDIT_CONFLICT", data: { base: { version: 1 }, current: { version: 2, body: "From B" } } });
    expect((await db.select().from(s.posts))[0]).toMatchObject({ currentVersion: 2, bodyMarkdown: "From B" });
  });
  it("a change that lands between the read and the write is noticed", async () => {
    const seen = await seed();
    await updatePost(db as unknown as Db, { postId: seen.id, editorId: "b", expectedVersion: 1, body: "From B" });
    const late = (post: typeof seen) => updatePost(db as unknown as Db, { postId: post.id, editorId: "c", expectedVersion: 1, body: "From C" }, post);
    expect(await late(seen).catch((e) => e)).toMatchObject({ code: "EDIT_CONFLICT", data: { current: { body: "From B" } } });
    const other = await seed();
    await trashPost(db as unknown as Db, { postId: other.id, actorId: "b" });
    expect(await code(late(other))).toBe("POST_IN_TRASH");
    expect(await db.select().from(s.postRevisions)).toHaveLength(3);
  });
  it("saving without changes creates no version", async () => {
    const p = await seed();
    expect(await tx((t) => updatePost(t, { postId: p.id, editorId: "b", expectedVersion: 1, title: "Tap water ", body: "Restaurants must serve tap water.  \r\n" }))).toMatchObject({ changed: false, post: { currentVersion: 1, coEditorCount: 0 } });
  });
  it("reverting adds a version instead of erasing history", async () => {
    const p = await seed();
    await tx((t) => updatePost(t, { postId: p.id, editorId: "b", expectedVersion: 1, title: "Tap water", body: "Changed" }));
    const { post } = await tx((t) => revertPost(t, { postId: p.id, editorId: "c", expectedVersion: 2, toVersion: 1 }));
    expect(post).toMatchObject({ currentVersion: 3, bodyMarkdown: "Restaurants must serve tap water.", coEditorCount: 2, lastEditSummary: "Restored v1" });
  });
  it("delete and undo keep the version, so reactions stay current", async () => {
    const p = await seed();
    await db.insert(s.reactions).values({ postId: p.id, userId: "c", kind: "well_sourced", postVersion: 1 });
    expect(await tx((t) => trashPost(t, { postId: p.id, actorId: "b", reason: "Duplicate" }))).toMatchObject({ deletedById: "b", deleteReason: "Duplicate" });
    expect(await code(tx((t) => updatePost(t, { postId: p.id, editorId: "b", expectedVersion: 1, body: "x" })))).toBe("POST_IN_TRASH");
    await tx((t) => trashPost(t, { postId: p.id, actorId: "b" }));
    expect(await tx((t) => restorePost(t, { postId: p.id, actorId: "a" }))).toMatchObject({ deletedAt: null, currentVersion: 1 });
    expect((await db.select().from(s.postEvents)).map((e) => e.type)).toEqual(["delete", "restore"]);
  });
});

describe("database guards", () => {
  it("rejects what the interface should never send", async () => {
    const p = await seed(); const other = await seed();
    const c = await tx((t) => addComment(t, { postId: p.id, authorId: "b", body: "Which country?", postVersion: 1 }));
    expect(await code(tx((t) => addComment(t, { postId: p.id, authorId: "b", body: "x", postVersion: 7 })))).toBe("23503");
    expect(await code(tx((t) => addComment(t, { postId: other.id, parentId: c.id, authorId: "b", body: "x", postVersion: 1 })))).toBe("COMMENT_NOT_FOUND");
    expect(await code(db.insert(s.comments).values({ postId: other.id, parentId: c.id, depth: 1, authorId: "b", bodyMarkdown: "x", postVersionAtCreation: 1 }))).toBe("23503");
    expect(await code(db.insert(s.reactions).values({ postId: p.id, userId: "b", kind: "new_angle", postVersion: 9 }))).toBe("23503");
    await db.insert(s.reactions).values({ postId: p.id, userId: "b", kind: "new_angle", postVersion: 1 });
    expect(await code(db.insert(s.reactions).values({ postId: p.id, userId: "b", kind: "new_angle", postVersion: 1 }))).toBe("23505");
    expect(await code(db.insert(s.user).values({ id: "d", name: "D", username: "Kenji.W", email: "d@palimpsest.local" }))).toBe("23514");
    expect(await code(db.update(s.posts).set({ deletedAt: new Date() }).where(eq(s.posts.id, p.id)))).toBe("23514");
  });
  it("feed and search use their indexes", async () => {
    await db.execute(sql`set enable_seqscan = off`); await db.execute(sql`set enable_sort = off`);
    const plan = async (q: ReturnType<typeof sql>) => JSON.stringify((await db.execute(sql`explain ${q}`)).rows);
    expect(await plan(sql`select id from posts where deleted_at is null and (created_at, id) < (now(), gen_random_uuid()) order by created_at desc, id desc limit 21`)).toContain("posts_feed_idx");
    expect(await plan(sql`select id from posts where deleted_at is null order by created_at desc, id desc limit 21`)).not.toContain("Sort");
    // On a tiny table the planner may pick anything, so fill it with rows in which the searched words are rare.
    await db.execute(sql`insert into posts (author_id, title, body_markdown) select 'a', 'Note ' || i, 'plain text number ' || i from generate_series(1, 3000) i`);
    await db.execute(sql`analyze posts`); await db.execute(sql`reset enable_seqscan`); await db.execute(sql`reset enable_sort`);
    expect(await plan(sql`select id from posts where deleted_at is null and search_vector @@ websearch_to_tsquery('english', 'tap water')`)).toContain("posts_search_idx");
  });
});

describe("comments", () => {
  const load = async (postId: string) => buildCommentTree((await db.select().from(s.comments).where(eq(s.comments.postId, postId)).orderBy(asc(s.comments.createdAt), asc(s.comments.id))).map((c) => ({ ...c, createdAt: c.createdAt.toISOString(), editedAt: c.editedAt?.toISOString() ?? null, author: { id: c.authorId, username: c.authorId, name: c.authorId } })));
  const say = (postId: string, parentId: string | null, body: string, authorId = "b") => tx((t) => addComment(t, { postId, parentId, authorId, body, postVersion: 1 }));

  it("nests five levels and keeps deeper replies next to their parent", async () => {
    const p = await seed(); let parent: string | null = null; const ids: string[] = [];
    for (let i = 0; i < 6; i++) { const c = await say(p.id, parent, `level ${i}`); ids.push(c.id); parent = c.id; }
    const rows = await db.select().from(s.comments).orderBy(asc(s.comments.createdAt));
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 3, 4, 4]);
    expect(rows[5].parentId).toBe(ids[3]);
    expect((await load(p.id))[0].replyCount).toBe(5);
  });
  it("hides deleted text, keeps the trace only while replies live, and keeps the counter right", async () => {
    const p = await seed(); const root = await say(p.id, null, "secret"); const reply = await say(p.id, root.id, "answer", "c");
    await tx((t) => setCommentDeleted(t, { commentId: root.id, userId: "b", deleted: true }));
    let tree: CommentNode[] = await load(p.id);
    expect(tree[0]).toMatchObject({ isDeleted: true, bodyMarkdown: null, author: null, replyCount: 1 });
    expect(JSON.stringify(tree)).not.toContain("secret");
    expect(await code(say(p.id, root.id, "late reply"))).toBe("COMMENT_DELETED");
    await tx((t) => setCommentDeleted(t, { commentId: reply.id, userId: "c", deleted: true }));
    expect(await load(p.id)).toEqual([]);
    expect((await db.select().from(s.posts))[0].commentCount).toBe(0);
    await tx((t) => setCommentDeleted(t, { commentId: reply.id, userId: "c", deleted: false }));
    tree = await load(p.id); expect(tree[0].replies[0].bodyMarkdown).toBe("answer");
    expect((await db.select().from(s.posts))[0].commentCount).toBe(1);
  });
  it("only the author can edit or delete a comment", async () => {
    const p = await seed(); const c = await say(p.id, null, "mine");
    expect(await code(tx((t) => editComment(t, { commentId: c.id, userId: "a", body: "x" })))).toBe("NOT_YOUR_COMMENT");
    expect(await code(tx((t) => setCommentDeleted(t, { commentId: c.id, userId: "a", deleted: true })))).toBe("NOT_YOUR_COMMENT");
    expect((await tx((t) => editComment(t, { commentId: c.id, userId: "b", body: "better" }))).editedAt).not.toBeNull();
  });
  it("closes discussion while the post is in Trash", async () => {
    const p = await seed(); await tx((t) => trashPost(t, { postId: p.id, actorId: "a" }));
    expect(await code(say(p.id, null, "x"))).toBe("POST_IN_TRASH");
    expect(await code(say("00000000-0000-4000-8000-000000000000", null, "x"))).toBe("POST_NOT_FOUND");
  });
});
