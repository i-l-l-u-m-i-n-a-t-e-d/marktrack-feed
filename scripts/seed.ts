// Fills an empty database with the demo corpus. Safe to run again: ids come from the corpus, so nothing is
// doubled and nothing that people added or changed since is touched.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { account, appMeta, comments, postEvents, postRevisions, posts, reactions, user, type SourceAttribution } from "@/db/schema";
import type { ReactionKind } from "@/lib/reactions/catalog";
import { diffStats } from "@/lib/diff/prose";
import { withScriptDb, type ScriptDb } from "./db";

interface Corpus {
  version: number;
  password: string;
  users: { username: string; name: string; email: string; joined: number; bio: string }[];
  posts: {
    slug: string; author: string; hoursAgo: number; title: string | null; source: SourceAttribution;
    versions: { editor: string; hoursAgo: number; summary: string | null; body: string }[];
    comments: { ref: string; parent: string | null; author: string; hoursAgo: number; onVersion: number; body: string }[];
    reactions: { user: string; kind: ReactionKind; onVersion: number; hoursAgo: number }[];
    trash: { by: string; reason: string; hoursAgo: number } | null;
  }[];
}

const NAMESPACE = Buffer.from("6f1d3c1e5a2b4e8f9c7d0a1b2c3d4e5f", "hex");

/** UUID version 5: the same name always gives the same id. */
function idOf(...parts: (string | number)[]) {
  const hash = createHash("sha1").update(NAMESPACE).update(parts.join("/")).digest().subarray(0, 16);
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  return hash.toString("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

export async function seed(db: ScriptDb) {
  const corpus: Corpus = JSON.parse(readFileSync("data/seed/corpus.json", "utf8"));
  return db.transaction(async (tx) => {
    // The first seeding sets "now". Later runs and a restore keep it, so the dates never drift.
    await tx.insert(appMeta).values({ key: "seed_anchor", value: new Date().toISOString() }).onConflictDoNothing();
    const [anchor] = await tx.select().from(appMeta).where(eq(appMeta.key, "seed_anchor"));
    const at = (hoursAgo: number) => new Date(Date.parse(anchor.value as string) - hoursAgo * 3_600_000);

    // Everything goes in with a handful of large inserts: the database can be half a world away.
    const people = new Map(corpus.users.map((u) => [u.username, idOf("user", u.username)]));
    const person = (username: string) => {
      const id = people.get(username);
      if (!id) throw new Error(`Unknown account in the corpus: ${username}`);
      return id;
    };
    const newUsers = await tx.insert(user).values(corpus.users.map((u) => ({
      id: person(u.username), name: u.name, email: u.email, emailVerified: true, username: u.username, bio: u.bio, createdAt: at(u.joined * 24), updatedAt: at(u.joined * 24),
    }))).onConflictDoNothing().returning({ id: user.id });
    if (newUsers.length) await tx.insert(account).values(await Promise.all(newUsers.map(async ({ id }) => ({
      id: idOf("account", id), accountId: id, providerId: "credential", userId: id, password: await hashPassword(corpus.password),
    }))));

    const deltasOf = (p: Corpus["posts"][number]) => p.versions.map((v, i) => i === 0 ? { added: 0, removed: 0 } : diffStats(p.versions[i - 1].body, v.body));
    const newPosts = await tx.insert(posts).values(corpus.posts.map((p) => {
      const last = p.versions.length, latest = p.versions[last - 1], delta = deltasOf(p)[last - 1], edited = last > 1;
      return {
        id: idOf("post", p.slug), authorId: person(p.author), title: p.title, bodyMarkdown: latest.body, currentVersion: last,
        coEditorCount: new Set(p.versions.map((v) => v.editor).filter((e) => e !== p.author)).size,
        lastEditorId: edited ? person(latest.editor) : null, lastEditedAt: edited ? at(latest.hoursAgo) : null,
        lastEditSummary: edited ? latest.summary : null, lastDeltaAdded: delta.added, lastDeltaRemoved: delta.removed,
        commentCount: p.comments.length, sourceAttribution: p.source, createdAt: at(p.hoursAgo), updatedAt: at(p.trash?.hoursAgo ?? latest.hoursAgo),
        deletedAt: p.trash && at(p.trash.hoursAgo), deletedById: p.trash && person(p.trash.by), deleteReason: p.trash && p.trash.reason,
      };
    })).onConflictDoNothing().returning({ id: posts.id });

    // A post that is already here keeps its history, comments and reactions exactly as people left them.
    const isNew = new Set(newPosts.map((p) => p.id));
    const fresh = corpus.posts.map((p) => ({ ...p, postId: idOf("post", p.slug) })).filter((p) => isNew.has(p.postId));
    const versionRows = fresh.flatMap((p) => {
      const deltas = deltasOf(p);
      return p.versions.map((v, i) => ({
        id: idOf("revision", p.slug, i + 1), postId: p.postId, versionNumber: i + 1, eventType: i === 0 ? ("create" as const) : ("edit" as const), title: p.title, bodyMarkdown: v.body,
        editSummary: v.summary, addedChars: deltas[i].added, removedChars: deltas[i].removed, editorId: person(v.editor), createdAt: at(v.hoursAgo),
      }));
    });
    const eventRows = fresh.flatMap((p) => p.trash ? [{ id: idOf("event", p.slug), postId: p.postId, type: "delete" as const, actorId: person(p.trash.by), reason: p.trash.reason, createdAt: at(p.trash.hoursAgo) }] : []);
    const commentRows = fresh.flatMap((p) => {
      const depth = new Map<string, number>();
      return p.comments.map((c) => {
        depth.set(c.ref, c.parent ? depth.get(c.parent)! + 1 : 0);
        return {
          id: idOf("comment", p.slug, c.ref), postId: p.postId, parentId: c.parent && idOf("comment", p.slug, c.parent), depth: depth.get(c.ref)!,
          authorId: person(c.author), bodyMarkdown: c.body, postVersionAtCreation: c.onVersion, createdAt: at(c.hoursAgo),
        };
      });
    });
    const reactionRows = fresh.flatMap((p) => p.reactions.map((r) => ({
      id: idOf("reaction", p.slug, r.user, r.kind), postId: p.postId, userId: person(r.user), kind: r.kind, postVersion: r.onVersion, createdAt: at(r.hoursAgo), updatedAt: at(r.hoursAgo),
    })));
    if (versionRows.length) await tx.insert(postRevisions).values(versionRows);
    if (eventRows.length) await tx.insert(postEvents).values(eventRows);
    if (commentRows.length) await tx.insert(comments).values(commentRows);
    if (reactionRows.length) await tx.insert(reactions).values(reactionRows);
    const added = { users: newUsers.length, posts: newPosts.length, versions: versionRows.length, comments: commentRows.length, reactions: reactionRows.length };
    await tx.insert(appMeta).values({ key: "corpus_version", value: corpus.version }).onConflictDoUpdate({ target: appMeta.key, set: { value: corpus.version, updatedAt: new Date() } });
    return added;
  });
}

/** Counts what the database really holds, so the counters on posts can be compared with the rows. */
export async function report(db: ScriptDb) {
  const { rows } = await db.execute(sql`select
    (select count(*)::int from posts where deleted_at is null) as feed, (select count(*)::int from posts where deleted_at is not null) as trash,
    (select count(*)::int from post_revisions) as versions, (select count(*)::int from comments) as comments, (select count(*)::int from reactions) as reactions,
    (select count(*)::int from posts p where comment_count <> (select count(*) from comments c where c.post_id = p.id and not c.is_deleted)
      or current_version <> (select max(version_number) from post_revisions r where r.post_id = p.id)) as wrong_counters`);
  return rows[0];
}

if (process.argv[1]?.endsWith("seed.ts")) {
  await withScriptDb(async (db, target) => {
    console.log(`Added to ${target}:`, await seed(db));
    console.log("Database now holds:", await report(db));
  });
}
