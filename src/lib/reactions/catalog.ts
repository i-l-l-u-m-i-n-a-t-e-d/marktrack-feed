/** Fixed order, never sorted by popularity. */
export const REACTIONS = [
  { kind: "exemplary", label: "Exemplary", meaning: "Clear, complete and worth learning from." },
  { kind: "well_sourced", label: "Well-sourced", meaning: "The main claims come with sources, evidence or clear limits." },
  { kind: "changed_mind", label: "Changed my mind", meaning: "I think about this differently after reading." },
  { kind: "new_angle", label: "New angle", meaning: "A fresh way to see the problem, even if still rough." },
  { kind: "needs_edit", label: "Needs edit", meaning: "Good content that needs clearer wording. You can fix it yourself." },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]["kind"];
export const REACTION_KINDS = REACTIONS.map((r) => r.kind) as [ReactionKind, ...ReactionKind[]];
