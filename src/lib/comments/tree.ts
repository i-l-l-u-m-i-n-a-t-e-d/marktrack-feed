// Builds the comment tree from one flat list in linear time.
export const MAX_DEPTH = 4; // five levels: 0-4

export interface CommentRow {
  id: string; parentId: string | null; depth: number; createdAt: string; editedAt: string | null;
  isDeleted: boolean; postVersionAtCreation: number; bodyMarkdown: string;
  author: { id: string; username: string; name: string };
}
export interface CommentNode {
  id: string; parentId: string | null; depth: number; createdAt: string; editedAt: string | null;
  isDeleted: boolean; postVersion: number;
  /** null when the comment is deleted: its text and author never leave the server. */
  bodyMarkdown: string | null; author: CommentRow["author"] | null;
  replies: CommentNode[]; replyCount: number;
}

/** Rows must be sorted by createdAt, oldest first. */
export function buildCommentTree(rows: CommentRow[]): CommentNode[] {
  const byId = new Map<string, CommentNode>();
  const roots: CommentNode[] = [];
  for (const r of rows) {
    byId.set(r.id, {
      id: r.id, parentId: r.parentId, depth: r.depth, createdAt: r.createdAt, editedAt: r.isDeleted ? null : r.editedAt,
      isDeleted: r.isDeleted, postVersion: r.postVersionAtCreation,
      bodyMarkdown: r.isDeleted ? null : r.bodyMarkdown, author: r.isDeleted ? null : r.author, replies: [], replyCount: 0,
    });
  }
  for (const r of rows) {
    const node = byId.get(r.id)!;
    const parent = r.parentId ? byId.get(r.parentId) : undefined;
    (parent ? parent.replies : roots).push(node);
  }
  // Walk backwards: a reply is always newer than its parent, so each node is counted once.
  for (let i = rows.length - 1; i >= 0; i--) {
    const node = byId.get(rows[i].id)!;
    node.replies = node.replies.filter((c) => !c.isDeleted || c.replies.length > 0);
    node.replyCount = node.replies.reduce((n, c) => n + c.replyCount + (c.isDeleted ? 0 : 1), 0);
  }
  return roots.filter((c) => !c.isDeleted || c.replies.length > 0);
}

/** A reply to the deepest level is placed next to the comment it answers. */
export function placeReply(parent: { id: string; parentId: string | null; depth: number }) {
  return parent.depth >= MAX_DEPTH ? { parentId: parent.parentId!, depth: MAX_DEPTH, flattened: true } : { parentId: parent.id, depth: parent.depth + 1, flattened: false };
}
