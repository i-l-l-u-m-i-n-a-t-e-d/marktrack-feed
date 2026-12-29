"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { undoToast } from "@/components/workshop/undoToast";
import { useViewer } from "@/components/workshop/viewer";
import { api } from "@/lib/client-api";
import { MAX_DEPTH, type CommentNode } from "@/lib/comments/tree";
import { keys, patchCard } from "@/lib/feed-cache";
import { normalizeMarkdown } from "@/lib/markdown/policy";
import type { PostCard } from "@/types/feed";
import type { CommentList } from "@/types/post";

const walk = (nodes: CommentNode[], change: (node: CommentNode) => CommentNode): CommentNode[] => nodes.map((n) => change({ ...n, replies: walk(n.replies, change) }));
export const isSending = (node: CommentNode) => node.id.startsWith("sending:");

export function useComments(post: PostCard) {
  const client = useQueryClient();
  const viewer = useViewer();
  const key = keys.comments(post.id);
  const list = useQuery({ queryKey: key, queryFn: ({ signal }) => api<CommentList>(`/posts/${post.id}/comments`, { signal }) });

  const edit = (change: (list: CommentList) => CommentList) => {
    client.setQueryData<CommentList>(key, (now) => {
      if (!now) return now;
      const next = change(now);
      if (next.count !== now.count) patchCard(client, post.id, (card) => ({ ...card, commentCount: card.commentCount + next.count - now.count }));
      return next;
    });
  };
  /** Runs a change at once and puts everything back if the server refuses. */
  const optimistic = <T>(change: (input: T) => (list: CommentList) => CommentList, title: string, after = "") => ({
    onMutate: async (input: T) => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<CommentList>(key);
      edit(change(input));
      return { before };
    },
    onError: (error: Error, _input: T, context: { before: CommentList | undefined } | undefined) => {
      const before = context?.before;
      if (before) edit(() => before);
      toast.add({ type: "error", title, description: error.message + after });
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });

  const add = useMutation({
    mutationFn: ({ body, parent }: { body: string; parent: CommentNode | null }) => api(`/posts/${post.id}/comments`, { method: "POST", body: { body, parentId: parent?.id ?? null, postVersion: post.version } }),
    ...optimistic<{ body: string; parent: CommentNode | null }>(({ body, parent }) => ({ nodes, count }) => {
      const node: CommentNode = {
        id: `sending:${Date.now()}`, parentId: parent?.id ?? null, depth: parent ? Math.min(MAX_DEPTH, parent.depth + 1) : 0, createdAt: new Date().toISOString(), editedAt: null, isDeleted: false,
        postVersion: post.version, bodyMarkdown: normalizeMarkdown(body), author: viewer && { id: viewer.id, username: viewer.username, name: viewer.name }, replies: [], replyCount: 0,
      };
      // The deepest level answers next to the comment, not under it. The server does the same.
      const under = parent && parent.depth >= MAX_DEPTH ? parent.parentId : parent?.id;
      return { count: count + 1, nodes: under ? walk(nodes, (n) => (n.id === under ? { ...n, replies: [...n.replies, node], replyCount: n.replyCount + 1 } : n)) : [...nodes, node] };
    }, "Your comment was not posted", " Your text is back in the form."),
  });

  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => api(`/comments/${id}`, { method: "PATCH", body: { body } }),
    ...optimistic<{ id: string; body: string }>(({ id, body }) => ({ nodes, count }) => ({
      count, nodes: walk(nodes, (n) => (n.id === id ? { ...n, bodyMarkdown: normalizeMarkdown(body), editedAt: new Date().toISOString() } : n)),
    }), "Your change was not saved", " Your text is kept under Edit."),
  });

  const restore = useMutation({
    mutationFn: (id: string) => api(`/comments/${id}/restore`, { method: "POST", body: {} }),
    onSuccess: () => { patchCard(client, post.id, (card) => ({ ...card, commentCount: card.commentCount + 1 })); return client.invalidateQueries({ queryKey: key }); },
    onError: (error) => toast.add({ type: "error", title: "The comment was not restored", description: error.message }),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/comments/${id}`, { method: "DELETE" }),
    ...optimistic<string>((id) => ({ nodes, count }) => ({
      count: count - 1, nodes: walk(nodes, (n) => (n.id === id ? { ...n, isDeleted: true, bodyMarkdown: null, author: null } : n)),
    }), "The comment was not deleted"),
    onSuccess: (_data, id) => undoToast("Comment deleted", undefined, () => restore.mutate(id)),
  });

  return { list, add, update, remove };
}
