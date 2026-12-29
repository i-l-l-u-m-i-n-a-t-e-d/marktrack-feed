import { describe, expect, it } from "vitest";
import { diffProse, diffStats } from "../../src/lib/diff/prose";
import { mergeEdits } from "../../src/lib/diff/merge";

const show = (a: string, b: string) => diffProse(a, b).map((p) => (p.type === "same" ? p.text : p.type === "added" ? `{+${p.text}+}` : `[-${p.text}-]`)).join("");
const back = (a: string, b: string, side: "before" | "after") => diffProse(a, b).filter((p) => p.type !== (side === "before" ? "added" : "removed")).map((p) => p.text).join("");

describe("prose diff", () => {
  it("marks whole words", () => expect(show("The law was passed in 1870.", "The law was passed in 1871.")).toBe("The law was passed in [-1870-]{+1871+}."));
  it("keeps apostrophes together", () => expect(show("It doesn't work", "It doesn’t work")).toBe("It [-doesn't-]{+doesn’t+} work"));
  it("groups a rewritten phrase instead of leaving scattered words", () => {
    const out = show("Most readers skip the first paragraph of a long post.", "Nearly everyone skips straight past the opening of a long post.");
    expect((out.match(/\[-/g) ?? []).length).toBeLessThanOrEqual(2);
    expect(out.endsWith("of a long post.")).toBe(true);
  });
  it("handles empty input without hanging", () => { expect(diffProse("", "")).toEqual([]); expect(show("", "a")).toBe("{+a+}"); expect(show("a", "")).toBe("[-a-]"); });
  it("is lossless both ways", () => {
    const a = "# Title\n\nOne two three.\n\n- item\n- other 😀 café", b = "# Better title\n\nOne three four.\n\n- item\n\n> quote 😀 cafe\u0301";
    expect(back(a, b, "before")).toBe(a); expect(back(a, b, "after")).toBe(b);
  });
  it("copes with a long post quickly", () => {
    const a = Array.from({ length: 4000 }, (_, i) => `word${i % 700}`).join(" "); const b = a.replace(/word5\b/g, "changed").replace(/word9\d\b/g, "");
    const t = performance.now(); expect(back(a, b, "after")).toBe(b); expect(performance.now() - t).toBeLessThan(1500);
  });
  it("counts characters", () => expect(diffStats("in 1870", "in 1871 or so")).toEqual({ added: 10, removed: 4 }));
});

describe("three-way merge", () => {
  const base = "Intro.\n\nMiddle.\n\nEnd.";
  it("merges edits to different paragraphs", () => expect(mergeEdits(base, "Better intro.\n\nMiddle.\n\nEnd.", "Intro.\n\nMiddle.\n\nBetter end.")).toMatchObject({ clean: true, text: "Better intro.\n\nMiddle.\n\nBetter end." }));
  it("reports a real clash", () => { const m = mergeEdits(base, "Intro.\n\nMine.\n\nEnd.", "Intro.\n\nTheirs.\n\nEnd."); expect(m.clean).toBe(false); expect(m.blocks.find((x) => x.type === "conflict")).toMatchObject({ mine: "Mine.", theirs: "Theirs.", base: "Middle." }); });
  it("does not clash when both made the same edit", () => expect(mergeEdits(base, "Intro.\n\nSame.\n\nEnd.", "Intro.\n\nSame.\n\nEnd.").clean).toBe(true));
});

describe("limits", () => {
  it("two long unrelated texts are compared quickly and without losing a character", () => {
    const text = (seed: number) => Array.from({ length: 5000 }, (_, i) => ((i * 7919 + seed) % 99991).toString(36)).join(" ").slice(0, 20_000);
    const [before, after] = [`Same start. ${text(1)} Same end.`, `Same start. ${text(50_000)} Same end.`];
    const started = performance.now();
    const parts = diffProse(before, after);
    expect(performance.now() - started).toBeLessThan(1500);
    expect(parts.filter((p) => p.type !== "added").map((p) => p.text).join("")).toBe(before);
    expect(parts.filter((p) => p.type !== "removed").map((p) => p.text).join("")).toBe(after);
  });
});
