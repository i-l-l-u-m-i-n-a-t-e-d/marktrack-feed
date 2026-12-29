import type { SourceAttribution } from "@/db/schema";
import type { PublicAuthor } from "@/lib/auth/types";
import type { ReactionKind } from "@/lib/reactions/catalog";

export const FEED_VIEWS = ["feed", "co-edited", "trash"] as const;
export type FeedView = (typeof FEED_VIEWS)[number];

export interface ReactionSummary {
  kind: ReactionKind;
  /** Reactions to the version on screen. */
  current: number;
  /** Reactions to earlier versions. Never mixed into one number without saying so. */
  earlier: number;
  /** Version the signed-in person reacted to, or null. */
  mine: number | null;
}

/** Everything a card shows. All dates are ISO strings, because this travels to the browser. */
export interface PostCard {
  id: string;
  title: string | null;
  bodyMarkdown: string;
  version: number;
  author: PublicAuthor;
  createdAt: string;
  updatedAt: string;
  coEditors: (PublicAuthor & { edits: number })[];
  coEditorCount: number;
  lastEdit: { editor: PublicAuthor; summary: string | null; added: number; removed: number; at: string } | null;
  commentCount: number;
  reactions: ReactionSummary[];
  source: SourceAttribution | null;
  trashed: { by: PublicAuthor; at: string; reason: string | null } | null;
}

export interface FeedPage {
  items: PostCard[];
  /** null means the end of the feed. */
  nextCursor: string | null;
}
