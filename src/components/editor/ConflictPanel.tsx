"use client";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { diffProse } from "@/lib/diff/prose";
import type { MergeBlock } from "@/lib/diff/merge";
import type { EditConflict } from "@/types/post";

export interface EditText { title: string; body: string }
type Side = "mine" | "theirs";

/** Shown only where two people changed the same lines. Everything else is already merged. */
export function ConflictPanel({ conflict, mine, blocks, onDone }: { conflict: EditConflict; mine: EditText; blocks: MergeBlock[]; onDone: (merged: EditText) => void }) {
  const theirs = { title: conflict.current.title ?? "", body: conflict.current.body }, base = conflict.base.title ?? "";
  const titleClash = mine.title !== theirs.title && mine.title !== base && theirs.title !== base;
  const passages = useMemo(() => blocks.flatMap((b, i) => (b.type === "conflict" ? [{ key: i, ...b }] : [])), [blocks]);
  const [choice, setChoice] = useState<Record<string, Side>>({});
  const name = conflict.current.editor.name.split(" ")[0];
  const left = passages.filter((p) => !choice[p.key]).length + (titleClash && !choice.title ? 1 : 0);

  const finish = () => onDone({
    title: titleClash ? (choice.title === "theirs" ? theirs.title : mine.title) : mine.title === base ? theirs.title : mine.title,
    body: blocks.map((b, i) => (b.type === "ok" ? b.text : b[choice[i] ?? "mine"])).join("\n"),
  });

  return (
    <section aria-labelledby="conflict-title" className="grid gap-5">
      <div>
        <h2 id="conflict-title" className="font-serif text-title font-semibold">{name} changed the same lines</h2>
        <p className="mt-1.5 text-muted-foreground">{name} saved v{conflict.current.version} while you were editing v{conflict.base.version}. Nothing of yours is lost. Choose what stays; you can still edit it before saving.</p>
      </div>
      {titleClash && <Choice label="Title" mine={mine.title} theirs={theirs.title} name={name} value={choice.title} onChange={(side) => setChoice({ ...choice, title: side })} />}
      {passages.map((p, i) => <Choice key={p.key} label={passages.length > 1 ? `Passage ${i + 1} of ${passages.length}` : "Passage"} mine={p.mine} theirs={p.theirs} name={name} value={choice[p.key]} onChange={(side) => setChoice({ ...choice, [p.key]: side })} />)}
      <div className="flex items-center gap-3">
        <Button onClick={finish} disabled={left > 0}>Continue editing</Button>
        <p role="status" className="text-meta text-muted-foreground">{left > 0 ? `${left} ${left === 1 ? "choice" : "choices"} left` : "Ready to review"}</p>
      </div>
    </section>
  );
}

function Choice({ label, mine, theirs, name, value, onChange }: { label: string; mine: string; theirs: string; name: string; value?: Side; onChange: (side: Side) => void }) {
  const group = useId();
  const option = (side: Side, title: string, text: string, other: string) => (
    <label className="block cursor-pointer rounded-md border border-border p-3 has-checked:border-foreground has-checked:bg-surface-subtle has-focus-visible:outline-2 has-focus-visible:outline-ring">
      <span className="flex items-center gap-2 font-medium"><input type="radio" name={group} checked={value === side} onChange={() => onChange(side)} className="accent-foreground outline-none" />{title}</span>
      <span className="mt-2 block font-serif text-[1rem] leading-6 whitespace-pre-wrap wrap-anywhere">{text.trim() ? <Distinct text={text} from={other} /> : <em className="text-muted-foreground">Removed</em>}</span>
    </label>
  );
  return (
    <fieldset>
      <legend className="mb-2 text-meta text-muted-foreground">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">{option("mine", "Keep mine", mine, theirs)}{option("theirs", `Keep ${name}’s`, theirs, mine)}</div>
    </fieldset>
  );
}

/** The text of one side, with the words the other side does not have marked. */
function Distinct({ text, from }: { text: string; from: string }) {
  return diffProse(from, text).filter((part) => part.type !== "removed")
    .map((part, i) => part.type === "added" ? <mark key={i} className="rounded-xs bg-diff-add-strong-bg text-diff-add-fg box-decoration-clone">{part.text}</mark> : part.text);
}
