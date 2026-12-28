"use client";
import { useId, useState } from "react";
import type { SourceAttribution } from "@/db/schema";

const list = new Intl.ListFormat("en");

/** Who really wrote this. A licence condition, so the link is a plain one without nofollow. */
export function SourceNote({ source }: { source: SourceAttribution }) {
  const link = "underline underline-offset-2 hover:text-foreground";
  const id = useId();
  const [open, setOpen] = useState(false);
  const more = [
    source.originalEditors.length ? `Edited by ${list.format(source.originalEditors)}.` : "",
    source.originalCommenters.length ? `Comments by ${list.format(source.originalCommenters)}.` : "",
    source.adaptationNote,
  ].filter(Boolean).join(" ");
  return (
    <div className="text-meta text-subtle-foreground">
      <p className="text-pretty">
        Adapted from{" "}
        <a href={source.originalUrl} target="_blank" rel="noopener" className={link}>{source.sourceName}</a>, by {list.format(source.originalAuthors)},{" "}
        <a href={source.licenseUrl} target="_blank" rel="license noopener" className={link}>{source.licenseId}</a>.{" "}
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={link}>{open ? "Hide credits" : "Full credits"}</button>
      </p>
      <p id={id} hidden={!open} className="mt-1.5 max-w-prose border-l border-border pl-3">Original: “{source.originalTitle}”, {source.originalDate}. {more}</p>
    </div>
  );
}
