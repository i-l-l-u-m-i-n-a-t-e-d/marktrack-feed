"use client";
// Markdown field: a plain textarea with the toolbar from @github/markdown-toolbar-element (MIT). The compact variant is for comments.
import { createElement as h, useEffect, useState, type KeyboardEvent, type DragEvent, type ClipboardEvent } from "react";

const BUTTONS = [["md-header", "Heading"], ["md-bold", "Bold"], ["md-italic", "Italic"], ["md-quote", "Quote"], ["md-unordered-list", "List"], ["md-code", "Code"], ["md-link", "Link"]] as const;
/** The toolbar element has no shortcuts of its own, so a shortcut presses the matching button. */
const SHORTCUTS: Record<string, string> = { b: "md-bold", i: "md-italic", k: "md-link", e: "md-code" };
const TEXT_ONLY = "Palimpsest is text only. Link to the image or file instead.";

export function MarkdownField({ id, label, value, onChange, onSubmit, onEscape, compact = false }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onSubmit: () => void; onEscape?: () => void; compact?: boolean;
}) {
  const [notice, setNotice] = useState("");
  useEffect(() => { void import("@github/markdown-toolbar-element"); }, []); // touches HTMLElement, so browser only
  const refuseFiles = (e: DragEvent | ClipboardEvent, data: DataTransfer | null) => {
    if (data && data.files.length > 0) { e.preventDefault(); setNotice(TEXT_ONLY); }
  };
  const keys = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === "Enter") { e.preventDefault(); onSubmit(); }
    const tag = mod && !e.shiftKey && !e.altKey ? SHORTCUTS[e.key.toLowerCase()] : undefined;
    if (tag) { e.preventDefault(); document.querySelector<HTMLElement>(`markdown-toolbar[for="${id}"] ${tag}`)?.click(); }
    if (e.key === "Escape" && onEscape) { e.preventDefault(); e.stopPropagation(); onEscape(); }
  };
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">{label}</label>
      {h("markdown-toolbar", { for: id, role: "toolbar", "aria-label": "Formatting" },
        BUTTONS.filter(([t]) => !compact || t !== "md-header").map(([tag, name]) => h(tag, { key: tag, role: "button", "aria-label": name, title: name, className: "inline-flex min-h-6 min-w-6 cursor-pointer px-2 text-sm" }, name)))}
      <textarea id={id} value={value} onChange={(e) => { setNotice(""); onChange(e.target.value); }} onKeyDown={keys}
        onPaste={(e) => refuseFiles(e, e.clipboardData)} onDrop={(e) => refuseFiles(e, e.dataTransfer)} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
        aria-describedby={`${id}-note`} rows={compact ? 3 : 10} className="block w-full resize-y field-sizing-content border border-input bg-transparent p-2" />
      <p id={`${id}-note`} role="status" className="text-sm">{notice}</p>
    </div>
  );
}
