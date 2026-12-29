"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { api, type ApiError } from "@/lib/client-api";
import { applyCard, findCard } from "@/lib/feed-cache";
import { postLabel } from "@/lib/post-label";
import { undoToast } from "@/components/workshop/undoToast";
import type { PostCard } from "@/types/feed";

/** Trash, restore and going back to a version. Each one can be undone from the message that confirms it. */
export function usePostActions() {
  const client = useQueryClient();
  const failed = (title: string) => (error: Error) => {
    toast.add({ type: "error", title, description: error.message });
    if ((error as ApiError).code === "EDIT_CONFLICT") void client.invalidateQueries({ queryKey: ["feed"] });
  };

  const restore = useMutation({
    mutationFn: (post: PostCard) => api<PostCard>(`/posts/${post.id}/restore`, { method: "POST", body: {} }),
    onMutate: (post) => applyCard(client, { ...post, trashed: null }),
    onSuccess: (card) => applyCard(client, card),
    onError: (error, post) => { applyCard(client, post); failed("The post was not restored")(error); },
  });

  const trash = useMutation({
    mutationFn: ({ post, reason }: { post: PostCard; reason: string }) => api<PostCard>(`/posts/${post.id}`, { method: "DELETE", body: { reason } }),
    onSuccess: (card) => {
      applyCard(client, card);
      undoToast("Moved to Trash", postLabel(card), () => restore.mutate(card));
    },
    onError: failed("The post was not moved to Trash"),
  });

  const revert = useMutation({
    mutationFn: ({ post, toVersion }: { post: PostCard; toVersion: number }) => api<PostCard>(`/posts/${post.id}/revert`, { method: "POST", body: { expectedVersion: post.version, toVersion } }),
    onSuccess: (card, { post, toVersion }) => {
      applyCard(client, card);
      if (card.version === post.version) return void toast.add({ title: `v${toVersion} has the same text as now` });
      undoToast(`v${toVersion} is back, saved as v${card.version}`, "Nothing was erased. Every version stays in History.", () => revert.mutate({ post: findCard(client, card.id) ?? card, toVersion: post.version }));
    },
    onError: failed("That version was not restored"),
  });

  return { trash, restore, revert };
}
