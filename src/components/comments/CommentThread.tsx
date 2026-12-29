"use client";
// Comment thread: nested lists where the guide line doubles as the collapse button.
import { createContext, useContext, useId, useState } from "react";
import { Ago, Author } from "@/components/post/bits";
import { useSignedIn, useViewer } from "@/components/workshop/viewer";
import type { CommentNode } from "@/lib/comments/tree";
import { Markdown } from "@/lib/markdown/Markdown";
import type { PostCard } from "@/types/feed";
import { CommentForm } from "./CommentForm";
import { isSending, type useComments } from "./useComments";

interface Thread { post: PostCard; actions: Pick<ReturnType<typeof useComments>, "add" | "update" | "remove">; onCompare: (from: number) => void }
const ThreadContext = createContext<Thread | null>(null);
export const ThreadProvider = ThreadContext.Provider;

export function CommentThread({ nodes }: { nodes: CommentNode[] }) {
  return <ol className="grid gap-6">{nodes.map((node) => <Item key={node.id} node={node} />)}</ol>;
}

const small = "min-h-6 text-meta text-muted-foreground underline-offset-3 hover:text-foreground hover:underline pointer-coarse:min-h-11 pointer-coarse:px-1";

function Item({ node }: { node: CommentNode }) {
  const { post, actions, onCompare } = useContext(ThreadContext)!;
  const viewer = useViewer(), signedIn = useSignedIn();
  const [open, setOpen] = useState(true);
  const [writing, setWriting] = useState<"reply" | "edit" | null>(null);
  const id = useId();
  const replies = `${node.replyCount} ${node.replyCount === 1 ? "reply" : "replies"}`;
  const mine = viewer !== null && node.author?.id === viewer.id;
  const sending = isSending(node);
  return (
    <li id={`comment-${node.id}`} className="min-w-0 scroll-mt-16">
      <article aria-label={node.author ? `Comment by ${node.author.name}` : "Deleted comment"} className={sending ? "opacity-60" : undefined}>
        {node.isDeleted || !node.author ? <p className="text-meta text-muted-foreground italic">Comment deleted</p> : (
          <>
            <header className="flex flex-wrap items-baseline gap-x-1.5 text-meta text-muted-foreground">
              <Author author={node.author} /> {sending ? "Sending…" : <Ago at={node.createdAt} />}{node.editedAt && <span>· edited</span>}
              {node.postVersion < post.version && (
                <button type="button" onClick={() => onCompare(node.postVersion)} className="underline-offset-3 hover:underline">· on v{node.postVersion}<span className="sr-only">, see what changed since</span></button>
              )}
            </header>
            {writing === "edit"
              ? <div className="mt-2"><CommentForm draftKey={`comment-edit:${node.id}`} label="Edit your comment" action="Save" initial={node.bodyMarkdown!} autoFocus onClose={() => setWriting(null)} onSend={(body) => actions.update.mutateAsync({ id: node.id, body })} /></div>
              : <div className="prose prose-small mt-1"><Markdown headingOffset={2}>{node.bodyMarkdown!}</Markdown></div>}
            {!sending && !post.trashed && writing !== "edit" && (
              <div className="mt-1 flex gap-3">
                <button type="button" className={small} onClick={() => signedIn(() => setWriting("reply"), { post: post.id, tab: "comments" })}>Reply</button>
                {mine && <button type="button" className={small} onClick={() => setWriting("edit")}>Edit</button>}
                {mine && <button type="button" className={small} onClick={() => actions.remove.mutate(node.id)}>Delete</button>}
              </div>
            )}
          </>
        )}
        {writing === "reply" && <div className="mt-3"><CommentForm draftKey={`comment:${post.id}:${node.id}`} label={`Reply to ${node.author?.name.split(" ")[0]}`} action="Reply" autoFocus onClose={() => setWriting(null)} onSend={(body) => { setOpen(true); return actions.add.mutateAsync({ body, parent: node }); }} /></div>}
      </article>
      {node.replies.length > 0 && (
        <div className="mt-5 grid grid-cols-[1rem_minmax(0,1fr)]">
          {/* The line is 1 px wide, its hit area is 24 px. */}
          <button type="button" aria-expanded={open} aria-controls={id} aria-label={`${open ? "Collapse" : "Show"} ${replies}`} onClick={() => setOpen(!open)}
            className="group/line relative before:absolute before:inset-y-0 before:-inset-x-1 before:content-['']">
            <span aria-hidden className="absolute inset-y-0 left-0 w-px bg-border-strong transition-colors group-hover/line:bg-foreground" />
          </button>
          <div className="min-w-0">
            {!open && <button type="button" onClick={() => setOpen(true)} className={small}>Show {replies}</button>}
            <div id={id} hidden={!open}><CommentThread nodes={node.replies} /></div>
          </div>
        </div>
      )}
    </li>
  );
}
