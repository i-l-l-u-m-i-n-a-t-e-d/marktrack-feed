// One Markdown policy shared by the editor, the server and the renderer.
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { gfm } from "micromark-extension-gfm";
import { visit } from "unist-util-visit";

export const POST_BODY_MAX = 20_000;
export const COMMENT_BODY_MAX = 4_000;

/** Elements we are willing to render. Everything else is dropped. */
export const ALLOWED_ELEMENTS = [
  "p", "br", "strong", "em", "del", "a", "blockquote", "ul", "ol", "li", "code", "pre", "hr",
  "h1", "h2", "h3", "h4", "table", "thead", "tbody", "tr", "th", "td",
] as const;

export type MarkdownIssueCode = "EMPTY" | "TOO_LONG" | "IMAGE" | "HTML" | "UNSAFE_LINK";
export interface MarkdownIssue { code: MarkdownIssueCode; line: number | null }

const SAFE_URL = /^(?:https?:\/\/|mailto:|\/(?!\/)|#)/i;
/** Returns the URL unchanged, or undefined when it must not become a link. */
export const safeUrl = (url: string): string | undefined => (SAFE_URL.test(url.trim()) ? url : undefined);

/** Canonical whitespace, so diffs between versions never show spacing noise. */
export function normalizeMarkdown(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200B\uFEFF]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Server-side check. Samples inside code are fine because they are plain text. */
export function checkMarkdown(source: string, max = POST_BODY_MAX): MarkdownIssue[] {
  const issues: MarkdownIssue[] = [];
  if (!source) issues.push({ code: "EMPTY", line: null });
  if (source.length > max) issues.push({ code: "TOO_LONG", line: null });
  if (issues.length) return issues;
  const tree = fromMarkdown(source, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] });
  visit(tree, (node) => {
    const line = node.position?.start.line ?? null;
    if (node.type === "image" || node.type === "imageReference") issues.push({ code: "IMAGE", line });
    if (node.type === "html") issues.push({ code: "HTML", line });
    if ((node.type === "link" || node.type === "definition") && !safeUrl(node.url)) issues.push({ code: "UNSAFE_LINK", line });
  });
  return issues;
}
