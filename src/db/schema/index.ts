// Domain schema: posts, their versions, comments and reactions. Accounts live in ./auth.
import { sql } from "drizzle-orm";
import {
  boolean, check, customType, foreignKey, index, integer, jsonb, pgEnum, pgTable, text, unique, uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { ts } from "./columns";

export * from "./auth";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

// Drizzle emits DESC NULLS LAST by default, while ORDER BY ... DESC in Postgres means NULLS FIRST.
// Without .nullsFirst() the planner cannot use these indexes for sorting.

export const revisionEvent = pgEnum("post_revision_event", ["create", "edit", "revert"]);
export const postEventType = pgEnum("post_event_type", ["delete", "restore"]);
export const reactionKind = pgEnum("reaction_kind", ["exemplary", "well_sourced", "changed_mind", "new_angle", "needs_edit"]);

export interface SourceAttribution {
  sourceName: string;
  originalTitle: string;
  originalUrl: string;
  originalAuthors: string[];
  /** People whose edits became versions of this post. */
  originalEditors: string[];
  /** People whose comments became the discussion under this post. */
  originalCommenters: string[];
  originalDate: string;
  licenseId: "CC BY-SA 2.5" | "CC BY-SA 3.0" | "CC BY-SA 4.0" | "CC BY 4.0" | "CC0 1.0";
  licenseUrl: string;
  adaptationNote: string;
}

export const posts = pgTable("posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  title: text("title"),
  bodyMarkdown: text("body_markdown").notNull(),
  currentVersion: integer("current_version").default(1).notNull(),
  // Provenance shown on the card. Recomputed in the same transaction as each new version.
  coEditorCount: integer("co_editor_count").default(0).notNull(),
  lastEditorId: text("last_editor_id").references(() => user.id, { onDelete: "restrict" }),
  lastEditedAt: ts("last_edited_at"),
  lastEditSummary: text("last_edit_summary"),
  lastDeltaAdded: integer("last_delta_added").default(0).notNull(),
  lastDeltaRemoved: integer("last_delta_removed").default(0).notNull(),
  commentCount: integer("comment_count").default(0).notNull(),
  sourceAttribution: jsonb("source_attribution").$type<SourceAttribution>(),
  createdAt: ts("created_at").defaultNow().notNull(),
  updatedAt: ts("updated_at").defaultNow().notNull(),
  deletedAt: ts("deleted_at"),
  deletedById: text("deleted_by_id").references(() => user.id, { onDelete: "restrict" }),
  deleteReason: text("delete_reason"),
  searchVector: tsvector("search_vector").generatedAlwaysAs(
    sql`setweight(to_tsvector('english', coalesce(title, '')), 'A') || setweight(to_tsvector('english', coalesce(body_markdown, '')), 'B')`,
  ),
}, (t) => [
  check("posts_trash_chk", sql`(${t.deletedAt} is null) = (${t.deletedById} is null)`),
  check("posts_counts_chk", sql`${t.currentVersion} >= 1 and ${t.commentCount} >= 0 and ${t.coEditorCount} >= 0`),
  index("posts_feed_idx").on(t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst()).where(sql`deleted_at is null`),
  index("posts_trash_idx").on(t.deletedAt.desc().nullsFirst(), t.id.desc().nullsFirst()).where(sql`deleted_at is not null`),
  index("posts_coedited_idx").on(t.updatedAt.desc().nullsFirst(), t.id.desc().nullsFirst()).where(sql`deleted_at is null and co_editor_count > 0`),
  index("posts_author_idx").on(t.authorId, t.createdAt.desc().nullsFirst()),
  index("posts_search_idx").using("gin", t.searchVector).where(sql`deleted_at is null`).with({ fastupdate: "off" }),
]);

/** Text versions. The number grows only when the title or the body changes. */
export const postRevisions = pgTable("post_revisions", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  eventType: revisionEvent("event_type").notNull(),
  title: text("title"),
  bodyMarkdown: text("body_markdown").notNull(),
  editSummary: text("edit_summary"),
  addedChars: integer("added_chars").default(0).notNull(),
  removedChars: integer("removed_chars").default(0).notNull(),
  editorId: text("editor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  createdAt: ts("created_at").defaultNow().notNull(),
}, (t) => [
  unique("post_revisions_version_uq").on(t.postId, t.versionNumber),
  check("post_revisions_version_chk", sql`${t.versionNumber} >= 1`),
  index("post_revisions_editor_idx").on(t.editorId, t.createdAt.desc().nullsFirst()),
]);

/** Moves to and from Trash. They are not text versions, so they never make reactions or comments look outdated. */
export const postEvents = pgTable("post_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  type: postEventType("type").notNull(),
  actorId: text("actor_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  reason: text("reason"),
  createdAt: ts("created_at").defaultNow().notNull(),
}, (t) => [index("post_events_post_idx").on(t.postId, t.createdAt.desc().nullsFirst())]);

export const comments = pgTable("comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  parentId: uuid("parent_id"),
  depth: integer("depth").default(0).notNull(),
  authorId: text("author_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  bodyMarkdown: text("body_markdown").notNull(),
  postVersionAtCreation: integer("post_version_at_creation").notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull(),
  createdAt: ts("created_at").defaultNow().notNull(),
  editedAt: ts("edited_at"),
}, (t) => [
  unique("comments_post_id_uq").on(t.postId, t.id),
  check("comments_not_own_parent_chk", sql`${t.parentId} <> ${t.id}`),
  check("comments_depth_chk", sql`${t.depth} between 0 and 4 and (${t.depth} = 0) = (${t.parentId} is null)`),
  // A parent must belong to the same post.
  foreignKey({ name: "comments_parent_fk", columns: [t.postId, t.parentId], foreignColumns: [t.postId, t.id] as [AnyPgColumn, AnyPgColumn] }).onDelete("cascade"),
  foreignKey({ name: "comments_version_fk", columns: [t.postId, t.postVersionAtCreation], foreignColumns: [postRevisions.postId, postRevisions.versionNumber] }).onDelete("cascade"),
  index("comments_post_idx").on(t.postId, t.createdAt),
  index("comments_author_idx").on(t.authorId, t.createdAt.desc().nullsFirst()),
]);

export const reactions = pgTable("reactions", {
  id: uuid("id").defaultRandom().primaryKey(),
  postId: uuid("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  kind: reactionKind("kind").notNull(),
  postVersion: integer("post_version").notNull(),
  createdAt: ts("created_at").defaultNow().notNull(),
  updatedAt: ts("updated_at").defaultNow().notNull(),
}, (t) => [
  unique("reactions_one_per_kind_uq").on(t.postId, t.userId, t.kind),
  foreignKey({ name: "reactions_version_fk", columns: [t.postId, t.postVersion], foreignColumns: [postRevisions.postId, postRevisions.versionNumber] }).onDelete("cascade"),
  index("reactions_post_idx").on(t.postId, t.kind, t.postVersion),
  index("reactions_user_idx").on(t.userId, t.updatedAt.desc().nullsFirst()),
]);

/** Facts about this database: which environment it is, and when it was first seeded. */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: ts("updated_at").defaultNow().notNull(),
});
