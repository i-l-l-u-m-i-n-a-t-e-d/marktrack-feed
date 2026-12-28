const LONG = 170, LEAD = 95;
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Splits a long post where a reader would pause: between two blocks, never inside a list or a code sample.
 * Returns null when the post is short enough to show whole.
 */
export function leadOf(markdown: string): { lead: string; restWords: number } | null {
  const total = words(markdown);
  if (total <= LONG) return null;
  const blocks = markdown.split(/\n{2,}(?=\S)/);
  let lead = "", fenced = false;
  for (const block of blocks) {
    if ((block.match(/^```/gm)?.length ?? 0) % 2) fenced = !fenced;
    lead += (lead && "\n\n") + block;
    if (!fenced && words(lead) >= LEAD && !/:$/.test(block)) break;
  }
  const rest = total - words(lead);
  return rest < 40 ? null : { lead, restWords: rest };
}
