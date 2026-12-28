// Shapes of what the browser sends. The same rules run in the form and on the server.
import { z } from "zod";
import { NOTE_MAX, TITLE_MAX } from "@/lib/limits";
import { checkMarkdown, COMMENT_BODY_MAX, normalizeMarkdown, POST_BODY_MAX } from "@/lib/markdown/policy";


const line = (max: number) => z.string().max(max).transform((value) => value.replace(/\s+/g, " ").trim() || null).nullable();

/** Text only: images, HTML and unsafe links are refused, not silently removed. */
const markdown = (max: number) => z.string().max(max * 2).transform((value, ctx) => {
  const text = normalizeMarkdown(value);
  for (const { code, line } of checkMarkdown(text, max)) ctx.addIssue({ code: "custom", message: code, params: { line } });
  return text;
});

export const versionNumber = z.int().min(1);

export const createPostInput = z.strictObject({ title: line(TITLE_MAX), body: markdown(POST_BODY_MAX) });
/** The title is always sent, because leaving it out would clear it. */
export const updatePostInput = createPostInput.extend({ expectedVersion: versionNumber, summary: line(NOTE_MAX).default(null) });
export const revertPostInput = z.strictObject({ expectedVersion: versionNumber, toVersion: versionNumber });
export const trashPostInput = z.strictObject({ reason: line(NOTE_MAX).default(null) });
export const commentBody = markdown(COMMENT_BODY_MAX);
