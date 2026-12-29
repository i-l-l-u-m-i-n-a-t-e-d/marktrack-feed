// Three-way merge for edit conflicts (HTTP 409).
import { diff3Merge } from "node-diff3";

export type MergeBlock = { type: "ok"; text: string } | { type: "conflict"; mine: string; base: string; theirs: string };

/** base: the version I started from; mine: my text; theirs: the version saved in the meantime. */
export function mergeEdits(base: string, mine: string, theirs: string): { clean: boolean; text: string | null; blocks: MergeBlock[] } {
  const lines = (s: string) => s.split("\n");
  const blocks = diff3Merge(lines(mine), lines(base), lines(theirs), { excludeFalseConflicts: true }).map((r): MergeBlock =>
    r.ok ? { type: "ok", text: r.ok.join("\n") } : { type: "conflict", mine: r.conflict!.a.join("\n"), base: r.conflict!.o.join("\n"), theirs: r.conflict!.b.join("\n") });
  const clean = blocks.every((b) => b.type === "ok");
  return { clean, text: clean ? blocks.map((b) => (b as { text: string }).text).join("\n") : null, blocks };
}
