import type { ReactionSummary } from "@/types/feed";
import type { ReactionKind } from "./catalog";

export const reactionTotal = (reactions: ReactionSummary[]) => reactions.reduce((n, r) => n + r.current + r.earlier, 0);
export const earlierTotal = (reactions: ReactionSummary[]) => reactions.reduce((n, r) => n + r.earlier, 0);

/** The same list with my reaction set to a version, or taken back with null. */
export function withMine(reactions: ReactionSummary[], kind: ReactionKind, version: number | null, current: number): ReactionSummary[] {
  return reactions.map((r) => {
    if (r.kind !== kind || r.mine === version) return r;
    const next = { ...r, mine: version };
    if (r.mine !== null) next[r.mine === current ? "current" : "earlier"] -= 1;
    if (version !== null) next[version === current ? "current" : "earlier"] += 1;
    return next;
  });
}
