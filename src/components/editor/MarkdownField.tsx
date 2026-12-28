"use client";
// Markdown field: a plain textarea with the toolbar from @github/markdown-toolbar-element (MIT). The compact variant is for comments.
import { IconBold, IconCode, IconHeading, IconItalic, IconLink, IconList, IconQuote, type Icon } from "@tabler/icons-react";
import { createElement as h, useEffect, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type Ref } from "react";
import { cn } from "@/lib/utils";

const BUTTONS: [tag: string, name: string, icon: Icon][] = [
  ["md-header", "Heading", IconHeading], ["md-bold", "Bold", IconBold], ["md-italic", "Italic", IconItalic], ["md-quote", "Quote", IconQuote],
  ["md-unordered-list", "List", IconList], ["md-code", "Code", IconCode], ["md-link", "Link", IconLink],
];
/** The toolbar element has no shortcuts of its own, so a shortcut presses the matching button. */
const SHORTCUTS: Record<string, string> = { b: "md-bold", i: "md-italic", k: "md-link", e: "md-code" };
const TEXT_ONLY = "Palimpsest is text only. Link to the image or file instead.";

interface Props {
  id: string; label: string; value: string; onChange: (value: string) => void; onSubmit: () => void; onEscape?: () => void;
  compact?: boolean; hideLabel?: boolean; placeholder?: string; error?: string | null; autoFocus?: boolean; ref?: Ref<HTMLTextAreaElement>;
}

export function MarkdownField({ id, label, value, onChange, onSubmit, onEscape, compact = false, hideLabel = false, placeholder, error, autoFocus, ref }: Props) {
  const [notice, setNotice] = useState("");
  useEffect(() => { void import("@github/markdown-toolbar-element"); }, []); // touches HTMLElement, so browser only
  const refuseFiles = (e: DragEvent | ClipboardEvent, data: DataTransfer | null) => {
    if (data && data.files.length > 0) { e.preventDefault(); setNotice(TEXT_ONLY); }
  };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const mod = e.metaKey || e.ctrlKey, key = e.key.toLowerCase();
    if (mod && (e.key === "Enter" || (key === "s" && !e.shiftKey))) { e.preventDefault(); onSubmit(); return; }
    const tag = mod && !e.shiftKey && !e.altKey ? SHORTCUTS[key] : undefined;
    if (tag) { e.preventDefault(); e.stopPropagation(); document.querySelector<HTMLElement>(`markdown-toolbar[for="${CSS.escape(id)}"] ${tag}`)?.click(); }
    if (e.key === "Escape" && onEscape) { e.preventDefault(); e.stopPropagation(); onEscape(); }
  };
  const message = error || notice;
  return (
    <div>
      <label htmlFor={id} className={cn("mb-1.5 block font-medium", hideLabel && "sr-only")}>{label}</label>
      <div className="rounded-md border border-input bg-background focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring has-aria-invalid:border-destructive">
        {h("markdown-toolbar", { for: id, role: "toolbar", "aria-label": "Formatting", class: "flex flex-wrap border-b border-border px-1 py-0.5" },
          BUTTONS.filter(([tag]) => !compact || tag !== "md-header").map(([tag, name, Glyph]) => h(tag, {
            key: tag, role: "button", "aria-label": name, title: name,
            class: "inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring pointer-coarse:size-10",
          }, <Glyph size={17} stroke={1.5} aria-hidden />)))}
        <textarea ref={ref} id={id} value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => { setNotice(""); onChange(e.target.value); }} onKeyDown={keys}
          onPaste={(e) => refuseFiles(e, e.clipboardData)} onDrop={(e) => refuseFiles(e, e.dataTransfer)} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
          aria-invalid={!!error || undefined} aria-describedby={`${id}-note`}
          className={cn("block w-full resize-y bg-transparent px-3 py-2.5 font-serif wrap-anywhere outline-none field-sizing-content placeholder:text-subtle-foreground", compact ? "min-h-20 text-[1rem] leading-6" : "min-h-52 text-[1.0625rem] leading-7")} />
      </div>
      <p id={`${id}-note`} role="status" className={cn("text-meta", message ? "mt-1.5" : "sr-only", error ? "text-destructive" : "text-muted-foreground")}>{message}</p>
    </div>
  );
}
