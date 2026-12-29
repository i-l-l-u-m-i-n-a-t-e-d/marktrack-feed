import type { CommentNode } from "@/lib/comments/tree";
import type { PublicAuthor } from "@/lib/auth/types";
import type { ReactionKind } from "@/lib/reactions/catalog";

export interface VersionInfo {
  version: number;
  event: "create" | "edit" | "revert";
  editor: PublicAuthor;
  at: string;
  summary: string | null;
  added: number;
  removed: number;
}

export interface TrashEvent { type: "delete" | "restore"; actor: PublicAuthor; reason: string | null; at: string }

/** Newest first. */
export interface PostHistory { versions: VersionInfo[]; events: TrashEvent[] }

/** Never changes once written, so the browser may keep it for as long as it likes. */
export interface VersionText { version: number; title: string | null; body: string; editor: PublicAuthor }

export interface EditConflict { base: VersionText; current: VersionText }

export interface CommentList { nodes: CommentNode[]; count: number }

export interface Reactor { kind: ReactionKind; version: number; user: PublicAuthor }

export interface RecentEdit { postId: string; title: string | null; excerpt: string; version: number; editor: PublicAuthor; summary: string | null; at: string }
