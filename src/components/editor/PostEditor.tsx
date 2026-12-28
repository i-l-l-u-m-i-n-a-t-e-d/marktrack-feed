"use client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState } from "react";
import { compare } from "@/components/history/text";
import { ProseDiff } from "@/components/history/ProseDiff";
import { usePostActions } from "@/components/post/usePostActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { undoToast } from "@/components/workshop/undoToast";
import { loginHref } from "@/lib/auth/return-to";
import { api, ApiError } from "@/lib/client-api";
import { mergeEdits, type MergeBlock } from "@/lib/diff/merge";
import { addCard, applyCard } from "@/lib/feed-cache";
import { NOTE_MAX, TITLE_MAX } from "@/lib/limits";
import { issueText } from "@/lib/markdown/messages";
import { Markdown } from "@/lib/markdown/Markdown";
import { checkMarkdown, normalizeMarkdown } from "@/lib/markdown/policy";
import { postLabel } from "@/lib/post-label";
import { feedHref } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { PostCard } from "@/types/feed";
import type { EditConflict } from "@/types/post";
import { ConflictPanel } from "./ConflictPanel";
import { MarkdownField } from "./MarkdownField";
import { useDraft } from "./useDraft";

/** A draft remembers the version it started from, so text typed yesterday cannot silently replace what was saved since. */
interface Draft { title: string; body: string; note: string; version: number; from: { title: string; body: string } }
const TABS = ["Write", "Preview", "Changes"] as const;

export function PostEditor({ post, onClose }: { post: PostCard | null; onClose: () => void }) {
  const client = useQueryClient();
  const { revert } = usePostActions();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const initial = useMemo(() => {
    const from = { title: post?.title ?? "", body: post?.bodyMarkdown ?? "" };
    return JSON.stringify({ ...from, note: "", version: post?.version ?? 0, from } satisfies Draft);
    // Only the version on screen when the editor opened counts. Later changes are found when saving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post?.id]);
  const stored = useDraft(post ? `edit:${post.id}` : "new", initial);
  const draft = useMemo(() => JSON.parse(stored.value) as Draft, [stored.value]);
  const update = (part: Partial<Draft>) => { setErrors({}); stored.change(JSON.stringify({ ...draft, ...part })); };

  const [tab, setTab] = useState<(typeof TABS)[number]>("Write");
  const [errors, setErrors] = useState<{ title?: string; body?: string; form?: string; login?: boolean }>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [clash, setClash] = useState<{ conflict: EditConflict; blocks: MergeBlock[] } | null>(null);
  const changed = draft.title.trim() !== draft.from.title || normalizeMarkdown(draft.body) !== normalizeMarkdown(draft.from.body);

  const save = useMutation({
    mutationFn: () => {
      const text = { title: draft.title, body: draft.body };
      return post
        ? api<PostCard>(`/posts/${post.id}`, { method: "PATCH", body: { ...text, summary: draft.note, expectedVersion: draft.version } })
        : api<PostCard>("/posts", { method: "POST", body: text });
    },
    onSuccess: (card) => {
      stored.discard();
      if (post) applyCard(client, card); else addCard(client, card);
      onClose();
      if (!post) return void toast.add({ title: "Posted", description: "Anyone can now improve it. You will see every change in its history." });
      undoToast(`Saved as v${card.version}`, postLabel(card), () => revert.mutate({ post: card, toVersion: card.version - 1 }));
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === "EDIT_CONFLICT") return resolve(error.data as EditConflict);
      if (error instanceof ApiError && error.code === "UNAUTHORIZED") return setErrors({ form: "Your session ended. Your text is saved in this browser.", login: true });
      setErrors({ form: `${error.message} Your text is still here.` });
    },
  });

  function resolve(conflict: EditConflict) {
    const name = conflict.current.editor.name.split(" ")[0];
    const merged = mergeEdits(conflict.base.body, normalizeMarkdown(draft.body), conflict.current.body);
    const base = conflict.base.title ?? "", theirs = conflict.current.title ?? "", mine = draft.title.trim();
    if (!merged.clean || (mine !== theirs && mine !== base && theirs !== base)) return setClash({ conflict, blocks: merged.blocks });
    rebase(conflict, { title: mine === base ? theirs : mine, body: merged.text! });
    setNotice(`Merged with ${name}’s changes. Review and save.`);
  }

  /** Continues from the newer version, so the next save builds on it. */
  function rebase(conflict: EditConflict, text: { title: string; body: string }) {
    update({ ...text, version: conflict.current.version, from: { title: conflict.current.title ?? "", body: conflict.current.body } });
    setClash(null);
    setTab("Changes");
  }

  function submit() {
    if (save.isPending) return;
    const issue = checkMarkdown(normalizeMarkdown(draft.body))[0];
    const next: typeof errors = issue ? { body: issueText(issue) } : post && !changed ? { form: "Nothing has changed yet." } : {};
    setErrors(next);
    if (issue) { setTab("Write"); requestAnimationFrame(() => formRef.current?.querySelector("textarea")?.focus()); }
    if (!Object.keys(next).length) save.mutate();
  }

  if (clash) return <ConflictPanel conflict={clash.conflict} blocks={clash.blocks} mine={{ title: draft.title.trim(), body: draft.body }}
    onDone={(text) => { rebase(clash.conflict, text); setNotice("Review the result and save."); }} />;

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); submit(); }} className="grid gap-4" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-muted-foreground">{post ? <>Editing v{draft.version} by <span className="font-medium text-foreground">{post.author.name}</span></> : "New post"}</p>
        <div role="tablist" aria-label="Editor view" className="flex gap-0.5">
          {TABS.filter((t) => t !== "Changes" || post).map((t) => (
            <button key={t} type="button" role="tab" id={`${id}-${t}`} aria-selected={tab === t} aria-controls={`${id}-panel`} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)}
              onKeyDown={(e) => { if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; const all = TABS.filter((x) => x !== "Changes" || post); const to = all[(all.indexOf(t) + (e.key === "ArrowRight" ? 1 : all.length - 1)) % all.length]; setTab(to); document.getElementById(`${id}-${to}`)?.focus(); }}
              className="h-8 rounded-md px-2.5 text-muted-foreground hover:text-foreground aria-selected:bg-surface-hover aria-selected:font-medium aria-selected:text-foreground pointer-coarse:h-11 pointer-coarse:px-3.5">{t}</button>
          ))}
        </div>
      </div>

      {(notice || (stored.restored && changed)) && (
        <p role="status" className="flex flex-wrap items-center gap-x-3 rounded-md bg-restore-subtle px-3 py-2 text-restore-subtle-fg">
          {notice ?? "Your unsaved text is back."}
          {!notice && <button type="button" className="font-medium underline underline-offset-3" onClick={() => { stored.discard(); }}>Discard it</button>}
        </p>
      )}

      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="grid gap-4">
        {tab === "Write" && (
          <>
            <div>
              <label htmlFor={`${id}-title`} className="mb-1.5 block font-medium">Title <span className="font-normal text-muted-foreground">(optional)</span></label>
              <Input id={`${id}-title`} value={draft.title} maxLength={TITLE_MAX} autoComplete="off" autoFocus={!post} onChange={(e) => update({ title: e.target.value })}
                onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && (e.key === "Enter" || e.key === "s")) { e.preventDefault(); submit(); } }} className="h-11 font-serif text-[1.25rem] font-semibold md:text-[1.25rem]" />
            </div>
            <MarkdownField id={`${id}-body`} label="Text" value={draft.body} onChange={(body) => update({ body })} onSubmit={submit} onEscape={onClose} error={errors.body} autoFocus={!!post}
              placeholder={post ? undefined : "Write in Markdown. Others will be able to edit it, and you will see every change."} />
          </>
        )}
        {tab === "Preview" && (
          <div className="min-h-52">
            {draft.title && <h2 className="font-serif text-title font-semibold text-balance">{draft.title}</h2>}
            <div className={cn("prose", draft.title && "mt-4")}>{draft.body.trim() ? <Markdown>{normalizeMarkdown(draft.body)}</Markdown> : <p className="text-muted-foreground">Nothing to preview yet.</p>}</div>
          </div>
        )}
        {tab === "Changes" && (
          <div className="min-h-52">{changed ? <ProseDiff {...compare(draft.from, { title: draft.title.trim(), body: normalizeMarkdown(draft.body) })} className="text-[1.0625rem] leading-7" /> : <p className="text-muted-foreground">Nothing has changed yet.</p>}</div>
        )}
      </div>

      {post && (
        <div>
          <label htmlFor={`${id}-note`} className="mb-1.5 block font-medium">What did you change? <span className="font-normal text-muted-foreground">(optional, shown in history)</span></label>
          <Input id={`${id}-note`} value={draft.note} maxLength={NOTE_MAX} autoComplete="off" onChange={(e) => update({ note: e.target.value })} />
        </div>
      )}

      {errors.form && <p role="alert" className="text-destructive">{errors.form} {errors.login && <a className="underline" href={loginHref(feedHref(post ? { post: post.id, mode: "edit" } : { mode: "new" }))}>Log in and continue</a>}</p>}
      <div className="flex flex-wrap items-center gap-2 max-sm:sticky max-sm:bottom-0 max-sm:-mx-4 max-sm:border-t max-sm:border-border max-sm:bg-background max-sm:px-4 max-sm:py-3 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : post ? "Save changes" : "Post"}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>{changed ? "Keep draft and close" : "Cancel"}</Button>
        <p className="ms-auto hidden text-meta text-subtle-foreground sm:block">Ctrl or ⌘ + Enter to save</p>
      </div>
    </form>
  );
}
