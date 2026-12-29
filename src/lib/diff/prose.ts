// Word-level prose diff: jsdiff compares tokens, diff-match-patch-es folds the noise into readable changes.
import { diffArrays } from "diff";
import { diffCleanupSemantic, type Diff } from "diff-match-patch-es";

export type DiffPart = { type: "same" | "added" | "removed"; text: string };

const words = new Intl.Segmenter("en", { granularity: "word" });
const tokenize = (s: string) => Array.from(words.segment(s), (x) => x.segment);

/** Comparing two long, unrelated texts takes time that grows with the square of the difference. */
const MAX_EDITS = 3_000;

/** Used past the limit: keeps the shared beginning and end, and shows the middle as replaced. */
function diffEnds(a: string[], b: string[]): DiffPart[] {
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const parts: DiffPart[] = [
    { type: "same", text: a.slice(0, start).join("") },
    { type: "removed", text: a.slice(start, a.length - end).join("") },
    { type: "added", text: b.slice(start, b.length - end).join("") },
    { type: "same", text: a.slice(a.length - end).join("") },
  ];
  return parts.filter((part) => part.text);
}

export function diffProse(before: string, after: string): DiffPart[] {
  if (before === after) return before ? [{ type: "same", text: before }] : [];
  if (!before) return [{ type: "added", text: after }];
  if (!after) return [{ type: "removed", text: before }];

  // Each distinct token becomes one character, so the cleanup works on whole words instead of letters.
  const table: string[] = [];
  const ids = new Map<string, string>();
  const encode = (tokens: string[]) => tokens.map((t) => {
    let c = ids.get(t);
    if (!c) { c = String.fromCharCode(table.length + 1); ids.set(t, c); table.push(t); }
    return c;
  }).join("");
  const decode = (s: string) => Array.from(s, (c) => table[c.charCodeAt(0) - 1]).join("");

  const [a, b] = [tokenize(before), tokenize(after)];
  const changes = diffArrays(a, b, { maxEditLength: MAX_EDITS });
  if (!changes) return diffEnds(a, b);
  const diffs: Diff[] = changes.map((p) => [p.added ? 1 : p.removed ? -1 : 0, encode(p.value)] as Diff);
  diffCleanupSemantic(diffs);
  return diffs.filter(([, s]) => s).map(([op, s]) => ({ type: op === 1 ? "added" : op === -1 ? "removed" : "same", text: decode(s) }));
}

export function diffStats(before: string, after: string) {
  let added = 0, removed = 0;
  for (const p of diffProse(before, after)) {
    if (p.type === "added") added += p.text.length;
    if (p.type === "removed") removed += p.text.length;
  }
  return { added, removed };
}
