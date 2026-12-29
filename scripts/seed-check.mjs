// Checks the corpus against the rules it was chosen by, and prints what the feed starts with.
import { readFileSync } from "node:fs";

const { users, posts } = JSON.parse(readFileSync("data/seed/corpus.json", "utf8"));
const errors = [];
const expect = (ok, message) => ok || errors.push(message);
const between = (n, low, high, what) => expect(n >= low && n <= high, `${what}: ${n}, expected ${low} to ${high}`);
const words = (text) => text.split(/\s+/).length;
const feed = posts.filter((p) => !p.trash), all = (key, list = posts) => list.flatMap((p) => p[key]);

between(users.length, 9, 9, "accounts");
between(feed.length, 37, 37, "posts in the feed");
between(posts.length - feed.length, 3, 3, "posts in Trash");
between(all("comments").length, 105, 118, "comments");
between(all("reactions").length, 170, 180, "reactions");
between(feed.filter((p) => words(p.versions.at(-1).body) <= 150).length, 20, 37, "posts short enough to show whole");
between(posts.filter((p) => p.versions.length > 1).length, 22, 40, "posts with a history");
between(posts.filter((p) => p.hoursAgo <= 24).length, 3, 3, "posts from the last day");
between(posts.filter((p) => p.hoursAgo > 24 && p.hoursAgo <= 168).length, 7, 7, "posts from the last week");
between(posts.filter((p) => p.hoursAgo > 168 && p.hoursAgo <= 720).length, 11, 11, "posts from the last month");
between(Math.max(...posts.map((p) => p.hoursAgo / 24)), 300, 330, "days covered");
expect(posts.every((p, i) => i === 0 || posts[i - 1].hoursAgo < p.hoursAgo), "posts are not in time order");
expect(feed.every((p, i) => i < 2 || !(feed[i - 1].author === p.author && feed[i - 2].author === p.author)), "three posts in a row by one author");
expect(feed.slice(0, 3).every((p) => p.author !== "hannah_greer"), "the reviewer's account wrote one of the three newest posts");
expect(posts.some((p) => new Set(p.reactions.map((r) => r.kind)).size === 5), "no post has all five reactions");
expect(feed.some((p) => !p.reactions.length), "no post without reactions");
expect(feed.some((p) => p.reactions.length && p.reactions.every((r) => r.onVersion < p.versions.length)), "no post with reactions only to an earlier version");

let deepest = 0;
for (const p of posts) {
  between(p.versions.length, 1, 6, `${p.slug} versions`);
  expect(p.source?.licenseUrl && p.source.originalUrl && p.source.originalAuthors.length, `${p.slug}: incomplete source`);
  const end = p.trash?.hoursAgo ?? 0;
  const times = [...p.versions, ...p.comments, ...p.reactions].map((x) => x.hoursAgo);
  expect(times.every((t) => t <= p.hoursAgo && t > end), `${p.slug}: something happened outside the life of the post`);
  expect(p.versions.every((v, i) => i === 0 || v.hoursAgo < p.versions[i - 1].hoursAgo), `${p.slug}: versions out of order`);
  expect(new Set(p.reactions.map((r) => `${r.user} ${r.kind}`)).size === p.reactions.length, `${p.slug}: the same reaction twice`);
  const names = [p.author, ...p.versions.map((v) => v.editor), ...p.comments.map((c) => c.author), ...p.reactions.map((r) => r.user), ...(p.trash ? [p.trash.by] : [])];
  expect(names.every((n) => users.some((u) => u.username === n)), `${p.slug}: someone without an account`);
  const seen = new Map();
  for (const c of p.comments) {
    const parent = seen.get(c.parent);
    expect(!c.parent || parent, `${p.slug} ${c.ref}: answers a missing comment`);
    expect(parent?.author !== c.author, `${p.slug} ${c.ref}: ${c.author} answers themselves`);
    expect(!parent || parent.hoursAgo > c.hoursAgo, `${p.slug} ${c.ref}: earlier than the comment it answers`);
    seen.set(c.ref, { ...c, depth: parent ? parent.depth + 1 : 0 });
    deepest = Math.max(deepest, seen.get(c.ref).depth);
  }
}
between(deepest, 4, 4, "deepest reply");

const table = users.map(({ username: u, joined }) => {
  const others = feed.filter((p) => p.author !== u);
  const row = {
    posts: feed.filter((p) => p.author === u).length,
    edits: others.flatMap((p) => p.versions).filter((v) => v.editor === u).length,
    comments: all("comments", feed).filter((c) => c.author === u).length,
    reactions: all("reactions", feed).filter((r) => r.user === u).length,
  };
  expect(row.posts >= 3 && row.edits >= (u === "hannah_greer" ? 10 : 1) && row.comments >= 3 && row.reactions >= 5, `${u} is too quiet: ${JSON.stringify(row)}`);
  expect(posts.every((p) => joined * 24 > p.hoursAgo), `${u} joined after the first post`);
  return { account: u, ...row };
});
for (const u of ["hannah_greer", "david_okafor"]) expect(feed.some((p) => p.author === u && p.versions.some((v) => v.editor !== u)), `nobody edited a post by ${u}`);

console.table(table);
console.log(`${feed.length} posts, ${posts.length - feed.length} in Trash, ${all("versions").length} versions, ${all("comments").length} comments, ${all("reactions").length} reactions`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
