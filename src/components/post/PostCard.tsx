"use client";
import { IconArrowBackUp, IconDots, IconGitCompare, IconHistory, IconLink, IconMessage, IconPencil, IconTrash } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { EditorFrame } from "@/components/editor/EditorFrame";
import { PostEditor } from "@/components/editor/PostEditor";
import { ProseDiff } from "@/components/history/ProseDiff";
import { compare } from "@/components/history/text";
import { ReactionBar } from "@/components/reactions/ReactionBar";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useUrl } from "@/components/workshop/useUrl";
import { useSignedIn } from "@/components/workshop/viewer";
import { registerCard } from "@/lib/actions/cards";
import { api } from "@/lib/client-api";
import { leadOf } from "@/lib/excerpt";
import { keys } from "@/lib/feed-cache";
import { Markdown } from "@/lib/markdown/Markdown";
import { postLabel } from "@/lib/post-label";
import { feedHref } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { PostCard as Post } from "@/types/feed";
import type { VersionText } from "@/types/post";
import { Ago, Author, Delta, VersionMark } from "./bits";
import { SourceNote } from "./SourceNote";
import { TrashDialog } from "./TrashDialog";
import { usePostActions } from "./usePostActions";

export function PostCard({ post, startOpen = false }: { post: Post; startOpen?: boolean }) {
  const { url, go } = useUrl();
  const signedIn = useSignedIn();
  const { trash, restore } = usePostActions();
  const lead = useMemo(() => leadOf(post.bodyMarkdown), [post.bodyMarkdown]);
  const [open, setOpen] = useState(startOpen);
  const [showChange, setShowChange] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reacting, setReacting] = useState(false);
  const label = postLabel(post), titleId = `post-${post.id}-title`;
  const selected = url.post === post.id;
  const editing = selected && url.mode === "edit" && !post.trashed;
  const edit = () => signedIn(() => go.edit(post.id), { post: post.id, mode: "edit" });

  const act = { history: () => void go.panel(post.id, "history"), comments: () => void go.panel(post.id, "comments"), copy: () => void copyLink(post.id), trash: () => signedIn(() => setAsking(true), { post: post.id }), restore: () => signedIn(() => restore.mutate(post), { view: "trash" }), change: () => setShowChange(!showChange) };
  useEffect(() => registerCard(post.id, {
    label, history: act.history, comments: act.comments, copy: act.copy,
    ...(post.version > 1 && { change: act.change }), ...(lead && { toggle: () => setOpen(!open) }),
    ...(post.trashed ? { restore: act.restore } : { edit, trash: act.trash, react: () => setReacting(true) }),
  }));

  // The editor took the place of the card, so keyboard users continue from the card, not from the top of the page.
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing && document.activeElement === document.body) document.getElementById(`post-${post.id}`)?.focus();
    wasEditing.current = editing;
  }, [editing, post.id]);

  if (editing) return <article aria-label={`Editing: ${label}`} className="py-10"><EditorFrame title={`Editing: ${label}`} onClose={go.closeEditor}><PostEditor key={post.id} post={post} onClose={go.closeEditor} /></EditorFrame></article>;

  return (
    <article id={`post-${post.id}`} data-post={post.id} aria-labelledby={titleId} tabIndex={-1}
      className={cn("relative scroll-mt-28 py-10 outline-none before:absolute before:inset-y-10 before:-left-2.5 before:w-0.5 sm:before:-left-4 lg:scroll-mt-0 focus-visible:before:bg-ring", selected && url.tab && "xl:before:bg-foreground")}>
      <header>
        <p className="flex flex-wrap items-center gap-x-1.5 text-meta text-muted-foreground">
          <Author author={post.author} /> <span aria-hidden>·</span> <Ago at={post.createdAt} />
          {post.coEditorCount > 0 && <><span aria-hidden>·</span> <span>with {post.coEditors[0].name.split(" ")[0]}{post.coEditorCount > 1 && ` and ${post.coEditorCount - 1} more`}</span></>}
        </p>
        <h2 id={titleId} className={cn("mt-1.5 font-serif text-title font-semibold text-pretty", !post.title && "sr-only")}>{label}</h2>
      </header>

      {post.trashed && (
        <p className="mt-3 rounded-md bg-destructive-subtle px-3 py-2 text-ui text-destructive-subtle-fg">
          <Author author={post.trashed.by} className="text-inherit" /> moved this to Trash <Ago at={post.trashed.at} />{post.trashed.reason ? `: “${post.trashed.reason}”` : "."}
        </p>
      )}

      <div className="mt-4 max-w-read">
        {showChange && post.version > 1
          ? <LastChange post={post} />
          : <div className="prose"><Markdown>{lead && !open ? lead.lead : post.bodyMarkdown}</Markdown></div>}
        {lead && !showChange && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 text-ui font-medium text-accent-ink underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:min-h-11">
            {open ? "Show less" : `Read the rest · ${lead.restWords} words`}
          </button>
        )}
      </div>

      {post.lastEdit && (
        <div className="mt-5 flex items-start gap-2.5 text-meta text-muted-foreground">
          <button type="button" onClick={act.history} aria-label={`v${post.version}, open history`} className="mt-px shrink-0 pr-1 pb-1 pointer-coarse:-m-3 pointer-coarse:p-3"><VersionMark version={post.version} /></button>
          <p className="min-w-0 pt-px">
            Last edited by <Author author={post.lastEdit.editor} /> <Ago at={post.lastEdit.at} />
            {post.lastEdit.summary && <>: <span className="text-foreground">{post.lastEdit.summary}</span></>}{" "}
            <Delta added={post.lastEdit.added} removed={post.lastEdit.removed} />
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        <ReactionBar post={post} open={reacting} setOpen={setReacting} onCompare={(from) => go.panel(post.id, "history", { from, to: post.version })} />
        <div className="ms-auto flex items-center">
          <Button variant="ghost" size="sm" onClick={act.comments} aria-label={`Comments: ${post.commentCount}`} aria-expanded={selected && url.tab === "comments"}>
            <IconMessage stroke={1.5} aria-hidden /><span className="nums">{post.commentCount}</span>
          </Button>
          {post.trashed
            ? <Button variant="restore" size="sm" className="ms-1" onClick={act.restore}><IconArrowBackUp stroke={1.5} aria-hidden />Restore</Button>
            : <Button variant="ghost" size="sm" onClick={edit}><IconPencil stroke={1.5} aria-hidden />Edit</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`More actions for ${label}`}><IconDots stroke={1.5} aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuItem onClick={act.history}><IconHistory stroke={1.5} />History</DropdownMenuItem>
              {post.version > 1 && <DropdownMenuItem onClick={act.change}><IconGitCompare stroke={1.5} />{showChange ? "Hide last change" : "Show last change"}</DropdownMenuItem>}
              <DropdownMenuItem onClick={act.copy}><IconLink stroke={1.5} />Copy link</DropdownMenuItem>
              {!post.trashed && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={act.trash}><IconTrash stroke={1.5} />Move to Trash…</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {post.source && <div className="mt-4"><SourceNote source={post.source} /></div>}
      <TrashDialog post={post} open={asking} onOpenChange={setAsking} pending={trash.isPending} onConfirm={(reason) => trash.mutate({ post, reason }, { onSettled: () => setAsking(false) })} />
    </article>
  );
}

async function copyLink(id: string) {
  const link = new URL(feedHref({ post: id }), window.location.origin).href;
  try {
    await navigator.clipboard.writeText(link);
    toast.add({ title: "Link copied" });
  } catch {
    toast.add({ title: "Copy this link", description: link });
  }
}

function LastChange({ post }: { post: Post }) {
  const previous = post.version - 1;
  const { data, error } = useQuery({ queryKey: keys.version(post.id, previous), queryFn: ({ signal }) => api<VersionText>(`/posts/${post.id}/versions/${previous}`, { signal }), staleTime: Infinity });
  if (error) return <p role="alert" className="text-ui text-destructive">{error.message}</p>;
  if (!data) return <p className="text-ui text-muted-foreground">Comparing v{previous} and v{post.version}…</p>;
  return <ProseDiff {...compare(data, { title: post.title, body: post.bodyMarkdown })} className="text-read" />;
}
