"use client";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { PanelError, PanelLoading } from "@/components/workshop/PanelState";
import { useUrl } from "@/components/workshop/useUrl";
import { useSignedIn, useViewer } from "@/components/workshop/viewer";
import type { PostCard } from "@/types/feed";
import { CommentForm } from "./CommentForm";
import { CommentThread, ThreadProvider } from "./CommentThread";
import { useComments } from "./useComments";

export function CommentsPanel({ post }: { post: PostCard }) {
  const { go } = useUrl();
  const viewer = useViewer(), signedIn = useSignedIn();
  const { list, add, update, remove } = useComments(post);
  const context = useMemo(() => ({ post, actions: { add, update, remove }, onCompare: (from: number) => go.panel(post.id, "history", { from, to: post.version }) }), [post, add, update, remove, go]);

  return (
    <div className="grid gap-7">
      {list.error ? <PanelError error={list.error} retry={() => void list.refetch()} />
        : !list.data ? <PanelLoading rows={Math.max(1, Math.min(4, post.commentCount))} />
        : list.data.nodes.length > 0 ? <ThreadProvider value={context}><CommentThread nodes={list.data.nodes} /></ThreadProvider>
        : <p className="text-muted-foreground">No comments yet. Ask a question, or fix the text yourself.</p>}
      {post.trashed ? <p className="border-t pt-5 text-muted-foreground">Restore this post to continue the conversation.</p>
        : viewer ? <div className="border-t pt-5"><CommentForm key={post.id} draftKey={`comment:${post.id}:`} label="Add a comment" action="Comment" onSend={(body) => add.mutateAsync({ body, parent: null })} /></div>
        : <div className="border-t pt-5"><Button variant="outline" onClick={() => signedIn(() => {}, { post: post.id, tab: "comments" })}>Log in to comment</Button></div>}
    </div>
  );
}
