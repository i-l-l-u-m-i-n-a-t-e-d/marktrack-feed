"use client";
import { useQuery } from "@tanstack/react-query";
import { IconArrowBackUp, IconTrash } from "@tabler/icons-react";
import { Ago, Author, Delta, VersionMark } from "@/components/post/bits";
import { usePostActions } from "@/components/post/usePostActions";
import { Button } from "@/components/ui/button";
import { useSignedIn } from "@/components/workshop/viewer";
import { useUrl } from "@/components/workshop/useUrl";
import { api } from "@/lib/client-api";
import { keys } from "@/lib/feed-cache";
import { cn } from "@/lib/utils";
import type { PostCard } from "@/types/feed";
import type { PostHistory, TrashEvent, VersionInfo, VersionText } from "@/types/post";
import { PanelError, PanelLoading } from "@/components/workshop/PanelState";
import { ProseDiff } from "./ProseDiff";
import { compare, withTitle } from "./text";

const what: Record<VersionInfo["event"], string> = { create: "wrote this", edit: "edited", revert: "went back" };

export function HistoryPanel({ post }: { post: PostCard }) {
  const { url, go } = useUrl();
  const { data, error, refetch } = useQuery({ queryKey: keys.history(post.id), queryFn: ({ signal }) => api<PostHistory>(`/posts/${post.id}/history`, { signal }) });
  if (error) return <PanelError error={error} retry={() => void refetch()} />;
  if (!data) return <PanelLoading rows={Math.min(5, post.version)} />;

  const newest = data.versions[0].version;
  const to = url.to && url.to <= newest ? url.to : newest;
  const from = url.from && url.from < to ? url.from : to - 1;
  const entries = [...data.versions.map((v) => ({ at: v.at, v })), ...data.events.map((e) => ({ at: e.at, e }))].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <ol aria-label="Versions, newest first" className="relative before:absolute before:inset-y-3 before:left-[0.8125rem] before:w-px before:bg-border">
      {entries.map((entry) => "e" in entry
        ? <EventRow key={entry.at + entry.e.type} event={entry.e} />
        : <VersionRow key={entry.v.version} info={entry.v} post={post} open={entry.v.version === to} from={from} newest={newest}
            onSelect={() => go.compare(Math.max(1, entry.v.version - 1), entry.v.version)} onCompare={(n) => go.compare(n, to)} />)}
    </ol>
  );
}

function EventRow({ event }: { event: TrashEvent }) {
  const Glyph = event.type === "delete" ? IconTrash : IconArrowBackUp;
  return (
    <li className="relative flex gap-3 py-3 text-meta text-muted-foreground">
      <span className="z-1 grid h-6 w-[1.6875rem] shrink-0 place-items-center bg-background"><Glyph size={15} stroke={1.5} aria-hidden /></span>
      <p className="pt-0.5"><Author author={event.actor} /> {event.type === "delete" ? "moved it to Trash" : "restored it"} <Ago at={event.at} />{event.reason && <>: “{event.reason}”</>}</p>
    </li>
  );
}

function VersionRow({ info, post, open, from, newest, onSelect, onCompare }: { info: VersionInfo; post: PostCard; open: boolean; from: number; newest: number; onSelect: () => void; onCompare: (from: number) => void }) {
  const signedIn = useSignedIn();
  const { revert } = usePostActions();
  const isNewest = info.version === newest;
  return (
    <li className="relative flex gap-3 py-3">
      <span className="z-1 w-[1.6875rem] shrink-0 pt-px"><VersionMark version={info.version} className={cn("-ml-px px-1", open && "border-foreground text-foreground")} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-meta text-muted-foreground">
          <Author author={info.editor} /> {what[info.event]} <Ago at={info.at} />{isNewest && <span className="ms-1.5 text-foreground">· current</span>}
        </div>
        {info.summary && <p className="mt-0.5 text-pretty">{info.summary}</p>}
        {!open && info.version > 1 && (
          <button type="button" onClick={onSelect} className="mt-1 text-meta text-accent-ink underline decoration-1 underline-offset-3 pointer-coarse:min-h-11">Show change <Delta added={info.added} removed={info.removed} /></button>
        )}
        {!open && info.version === 1 && <button type="button" onClick={onSelect} className="mt-1 text-meta text-accent-ink underline decoration-1 underline-offset-3 pointer-coarse:min-h-11">Show the first version</button>}
        {open && (
          <div className="mt-3">
            {info.version > 1 && (
              <label className="mb-3 flex items-center gap-2 text-meta text-muted-foreground">
                Compared with
                <select value={from} onChange={(e) => onCompare(Number(e.target.value))} className="h-7 rounded-md border border-input bg-background px-1.5 font-mono text-foreground pointer-coarse:h-11">
                  {Array.from({ length: info.version - 1 }, (_, i) => info.version - 1 - i).map((n) => <option key={n} value={n}>v{n}</option>)}
                </select>
              </label>
            )}
            <Comparison postId={post.id} from={info.version > 1 ? from : null} to={info.version} />
            {!isNewest && !post.trashed && (
              <Button variant="restore" size="sm" className="mt-4" disabled={revert.isPending} onClick={() => signedIn(() => revert.mutate({ post, toVersion: info.version }), { post: post.id, tab: "history", to: info.version })}>
                <IconArrowBackUp stroke={1.5} aria-hidden />{revert.isPending ? "Restoring…" : `Go back to v${info.version}`}
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Versions never change, so each one is fetched once. */
const useVersion = (postId: string, n: number | null) =>
  useQuery({ queryKey: keys.version(postId, n ?? 0), queryFn: ({ signal }) => api<VersionText>(`/posts/${postId}/versions/${n}`, { signal }), staleTime: Infinity, enabled: n !== null });

function Comparison({ postId, from, to }: { postId: string; from: number | null; to: number }) {
  const before = useVersion(postId, from), after = useVersion(postId, to);
  const error = before.error ?? after.error;
  if (error) return <PanelError error={error} retry={() => { void before.refetch(); void after.refetch(); }} />;
  if (!after.data || (from !== null && !before.data)) return <PanelLoading rows={2} />;
  if (from === null) return <p className="font-serif text-[1rem] leading-6.5 whitespace-pre-wrap wrap-anywhere">{withTitle(after.data)}</p>;
  return <ProseDiff {...compare(before.data!, after.data)} />;
}
