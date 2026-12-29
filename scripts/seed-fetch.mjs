// Downloads the source material for the demo posts from the public Stack Exchange API and 18F's repositories.
// Raw answers stay in .cache/, which git ignores: the API allows 300 requests a day.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { POSTS } from "../data/seed/selection.mjs";

const DIR = ".cache/seed";
mkdirSync(DIR, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(name, url) {
  const file = `${DIR}/${name}`;
  if (existsSync(file)) return readFileSync(file, "utf8");
  const response = await fetch(url, { headers: { "User-Agent": "seed-builder" } });
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status} ${url} ${text.slice(0, 200)}`);
  writeFileSync(file, text);
  await wait(150);
  return text;
}

async function pages(name, path, params) {
  const items = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ ...params, page: String(page), pagesize: "100" });
    const data = JSON.parse(await get(`${name}-${page}.json`, `https://api.stackexchange.com/2.3${path}?${query}`));
    items.push(...data.items);
    if (data.backoff) await wait(data.backoff * 1000);
    if (!data.has_more) return { items, left: data.quota_remaining };
  }
}

// One filter that adds bodies, titles, licences and reply targets to the default fields.
const include = "answer.body;answer.title;answer.link;answer.content_license;answer.last_editor;answer.share_link;comment.body;comment.reply_to_user;comment.link;comment.content_license;revision.body;revision.title;revision.content_license;revision.comment;revision.is_rollback";
const { items: [{ filter }] } = JSON.parse(await get("filter.json", `https://api.stackexchange.com/2.3/filters/create?${new URLSearchParams({ include, base: "default", unsafe: "false" })}`));

const bySite = Object.groupBy(POSTS.filter((p) => p.id), (p) => p.site);
let left;
for (const [site, posts] of Object.entries(bySite)) {
  const ids = posts.map((p) => p.id).join(";");
  const common = { site, filter };
  await pages(`${site}-answers`, `/answers/${ids}`, common);
  await pages(`${site}-revisions`, `/posts/${ids}/revisions`, common);
  ({ left } = await pages(`${site}-comments`, `/answers/${ids}/comments`, { ...common, order: "asc", sort: "creation" }));
}
for (const post of POSTS.filter((p) => p.raw)) await get(`${post.slug}.md`, post.raw);
console.log(`Downloaded ${POSTS.length} sources. API requests left today: ${left ?? "unchanged"}`);
