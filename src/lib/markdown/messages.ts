import type { MarkdownIssue, MarkdownIssueCode } from "./policy";

const TEXT: Record<MarkdownIssueCode, string> = {
  EMPTY: "Write something first.",
  TOO_LONG: "This text is too long.",
  IMAGE: "Palimpsest is text only. Link to the image instead.",
  HTML: "HTML is not supported. Use Markdown, or put the tag in `code`.",
  UNSAFE_LINK: "This link cannot be used. Links start with https:, http: or mailto:.",
};

export function issueText({ code, line }: MarkdownIssue) {
  return line && code !== "EMPTY" && code !== "TOO_LONG" ? `Line ${line}: ${TEXT[code]}` : TEXT[code];
}
