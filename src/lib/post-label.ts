/** A name for a post in menus, toasts and lists: its title, or how it begins. */
export function postLabel(post: { title: string | null; bodyMarkdown?: string; excerpt?: string }) {
  if (post.title) return post.title;
  const text = (post.bodyMarkdown ?? post.excerpt ?? "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#>*_`~]/g, "").replace(/\s+/g, " ").trim();
  const sentence = text.match(/^.{1,70}?[.!?](?=\s|$)/)?.[0] ?? text;
  return sentence.length > 70 ? `${sentence.slice(0, 67).trimEnd()}…` : sentence || "Untitled post";
}
