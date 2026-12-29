// Reactions are single statements, so they skip the transaction and stay quick.
import { and, asc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { posts, reactions, user } from "@/db/schema";
import { DomainError } from "@/lib/errors";
import type { Reactor } from "@/types/post";
import type { ReactionKind } from "./catalog";

/**
 * Adds a reaction to the version the person had on screen, or moves their earlier one to it. Safe to repeat.
 * Selecting from posts makes "does it exist, is it in Trash, is there such a version" part of the same statement.
 */
export async function setReaction(db: Db, input: { postId: string; userId: string; kind: ReactionKind; version: number }) {
  const { rows } = (await db.execute(sql`
    insert into ${reactions} (post_id, user_id, kind, post_version)
    select p.id, ${input.userId}, ${input.kind}::reaction_kind, ${input.version}::int from ${posts} p
    where p.id = ${input.postId}::uuid and p.deleted_at is null and ${input.version}::int between 1 and p.current_version
    on conflict (post_id, user_id, kind) do update set post_version = excluded.post_version, updated_at = now()
    returning post_version as version`)) as unknown as { rows: { version: number }[] };
  if (!rows.length) throw new DomainError(409, "POST_IN_TRASH");
  return rows[0];
}

export async function removeReaction(db: Db, input: { postId: string; userId: string; kind: ReactionKind }) {
  await db.delete(reactions).where(and(eq(reactions.postId, input.postId), eq(reactions.userId, input.userId), eq(reactions.kind, input.kind)));
  return { version: null };
}

export async function getReactors(db: Db, postId: string): Promise<Reactor[]> {
  return db.select({ kind: reactions.kind, version: reactions.postVersion, user: { id: user.id, username: user.username, name: user.name } })
    .from(reactions).innerJoin(user, eq(user.id, reactions.userId)).where(eq(reactions.postId, postId)).orderBy(asc(reactions.createdAt));
}
