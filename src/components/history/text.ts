interface Text { title: string | null; body: string }
export const withTitle = ({ title, body }: Text) => (title ? `${title}\n\n${body}` : body);

/** The title is part of a version, but it is worth showing only when it changed. */
export const compare = (before: Text, after: Text) =>
  (before.title ?? "") === (after.title ?? "") ? { before: before.body, after: after.body } : { before: withTitle(before), after: withTitle(after) };
