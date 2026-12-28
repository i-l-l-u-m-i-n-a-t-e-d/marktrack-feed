"use client";
import { useMemo } from "react";
import { diffProse } from "@/lib/diff/prose";
import { cn } from "@/lib/utils";

/** What changed between two texts, as a proofreader would mark it. Long stretches without a change are folded away. */
export function ProseDiff({ before, after, className }: { before: string; after: string; className?: string }) {
  const parts = useMemo(() => diffProse(before, after), [before, after]);
  if (before === after) return <p className="text-ui text-muted-foreground">These two versions have the same text.</p>;
  return (
    <div className={cn("font-serif text-[1rem] leading-6.5 wrap-anywhere whitespace-pre-wrap", className)}>
      {parts.map((part, i) => {
        if (part.type === "added") return <ins key={i} className="bg-diff-add-bg text-diff-add-fg decoration-diff-add-border decoration-1 underline-offset-3 box-decoration-clone">{part.text}</ins>;
        if (part.type === "removed") return <del key={i} className="bg-diff-del-bg text-diff-del-fg decoration-diff-del-border decoration-1 box-decoration-clone">{part.text}</del>;
        return <span key={i}>{fold(part.text, i > 0, i < parts.length - 1)}</span>;
      })}
    </div>
  );
}

const KEEP = 140;
/** Keeps the words next to a change and cuts at a space. */
function fold(text: string, changeBefore: boolean, changeAfter: boolean) {
  if (text.length < KEEP * 3) return text;
  const head = changeBefore ? text.slice(0, text.indexOf(" ", KEEP)) : "";
  const tail = changeAfter ? text.slice(text.lastIndexOf(" ", text.length - KEEP)) : "";
  const hidden = text.slice(head.length, text.length - tail.length).split(/\s+/).filter(Boolean).length;
  return <>{head}<span className="mx-1 rounded-sm bg-surface-subtle px-1.5 font-sans text-meta whitespace-nowrap text-muted-foreground">{hidden} words unchanged</span>{tail}</>;
}
