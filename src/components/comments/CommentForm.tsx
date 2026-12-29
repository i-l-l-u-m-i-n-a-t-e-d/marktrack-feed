"use client";
import { useId, useState } from "react";
import { MarkdownField } from "@/components/editor/MarkdownField";
import { giveBack, useDraft } from "@/components/editor/useDraft";
import { Button } from "@/components/ui/button";
import { issueText } from "@/lib/markdown/messages";
import { checkMarkdown, COMMENT_BODY_MAX, normalizeMarkdown } from "@/lib/markdown/policy";

export function CommentForm({ draftKey, label, action, initial = "", onSend, onClose, autoFocus }: {
  draftKey: string; label: string; action: string; initial?: string; onSend: (body: string) => Promise<unknown>; onClose?: () => void; autoFocus?: boolean;
}) {
  const id = useId();
  const draft = useDraft(draftKey, initial);
  const [error, setError] = useState<string | null>(null);
  const send = () => {
    const body = normalizeMarkdown(draft.value);
    const issue = checkMarkdown(body, COMMENT_BODY_MAX)[0];
    if (issue) return setError(issueText(issue));
    draft.discard();
    if (body !== normalizeMarkdown(initial)) onSend(body).catch(() => giveBack(draftKey, body)); // the toast says what went wrong
    onClose?.();
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="grid gap-2">
      <MarkdownField id={id} label={label} compact value={draft.value} onChange={(value) => { setError(null); draft.change(value); }} onSubmit={send} onEscape={onClose} error={error} autoFocus={autoFocus} />
      <div className="flex gap-1.5">
        <Button type="submit" size="sm">{action}</Button>
        {onClose && <Button type="button" size="sm" variant="ghost" onClick={onClose}>Cancel</Button>}
      </div>
    </form>
  );
}
