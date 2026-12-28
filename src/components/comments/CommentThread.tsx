"use client";
// Comment thread: nested lists where the guide line doubles as the collapse button.
import { useId, useState } from "react";
import type { CommentNode } from "@/lib/comments/tree";
import { Markdown } from "@/lib/markdown/Markdown";

interface ThreadProps { nodes: CommentNode[]; postId: string; postVersion: number; viewerId: string | null; onReply?: (node: CommentNode) => void }

export function CommentThread(props: ThreadProps) {
  return <ol className="space-y-6">{props.nodes.map((n) => <Item key={n.id} node={n} {...props} />)}</ol>;
}

function Item({ node, ...props }: ThreadProps & { node: CommentNode }) {
  const [open, setOpen] = useState(true);
  const id = useId();
  const replies = `${node.replyCount} ${node.replyCount === 1 ? "reply" : "replies"}`;
  const outdated = !node.isDeleted && node.postVersion < props.postVersion;
  return (
    <li id={`comment-${node.id}`} className="min-w-0 scroll-mt-16">
      <article aria-label={node.author ? `Comment by ${node.author.name}` : "Deleted comment"}>
        {node.isDeleted ? <p className="text-sm italic text-muted-foreground">[comment deleted]</p> : (
          <>
            <header className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
              <a href={`/@${node.author!.username}`} className="font-semibold text-foreground">{node.author!.name}</a>
              <time dateTime={node.createdAt}>{node.createdAt.slice(0, 10)}</time>
              {node.editedAt && <span>edited</span>}
              {outdated && <a className="tabular-nums underline underline-offset-2" href={`/?post=${props.postId}&tab=history&from=${node.postVersion}&to=${props.postVersion}`}>on v{node.postVersion}<span className="sr-only">, see what changed since</span></a>}
            </header>
            <div className="mt-1 wrap-anywhere [&_pre]:overflow-x-auto"><Markdown headingOffset={2}>{node.bodyMarkdown!}</Markdown></div>
            {props.viewerId && <button type="button" onClick={() => props.onReply?.(node)} className="mt-1 min-h-6 min-w-6 text-sm text-muted-foreground">Reply</button>}
          </>
        )}
      </article>
      {node.replies.length > 0 && (
        <div className="mt-4 grid grid-cols-[1rem_minmax(0,1fr)]">
          {/* The line is 1 px wide, its hit area is 24 px. */}
          <button type="button" aria-expanded={open} aria-controls={id} aria-label={`${open ? "Collapse" : "Show"} ${replies}`} onClick={() => setOpen(!open)}
            className="relative before:absolute before:inset-y-0 before:-inset-x-1 before:content-['']">
            <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-border" />
          </button>
          <div className="min-w-0">
            {!open && <button type="button" onClick={() => setOpen(true)} className="min-h-6 text-sm text-muted-foreground">Show {replies}</button>}
            <div id={id} hidden={!open}><CommentThread {...props} nodes={node.replies} /></div>
          </div>
        </div>
      )}
    </li>
  );
}
