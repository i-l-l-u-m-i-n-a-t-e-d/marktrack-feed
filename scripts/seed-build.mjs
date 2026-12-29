// Turns downloaded sources into data/seed/corpus.json: real texts, real revisions, real discussions.
// Editors and commenters are replaced with the demo accounts; the original names stay in the attribution.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import TurndownService from "turndown";
import { diffStats } from "../src/lib/diff/prose.ts";
import { checkMarkdown, COMMENT_BODY_MAX, normalizeMarkdown } from "../src/lib/markdown/policy.ts";
import { POSTS } from "../data/seed/selection.mjs";
import { CAST, DEMO_PASSWORD } from "../data/seed/cast.mjs";
import { COMMENTS, FIXES } from "../data/seed/choices.mjs";
import { castAll } from "./seed-cast.mjs";

const DIR = ".cache/seed";
const SITES = { ux: "User Experience", english: "English Language & Usage", ell: "English Language Learners", softwareengineering: "Software Engineering", webmasters: "Webmasters", cooking: "Seasoned Advice", gardening: "Gardening & Landscaping", outdoors: "The Great Outdoors", crafts: "Arts & Crafts", hsm: "History of Science and Mathematics", bicycles: "Bicycles", diy: "Home Improvement", graphicdesign: "Graphic Design", writing: "Writing", linguistics: "Linguistics", skeptics: "Skeptics" };
const MAX_VERSIONS = 6;

const td = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*", hr: "---" });
td.addRule("plainLink", { filter: "a", replacement: (text, node) => {
  const href = node.getAttribute("href");
  return !text.trim() ? "" : text.replace(/\\/g, "") === href ? href.replace(/^http:/, "https:") : !href || /^#/.test(href) ? text : `[${text}](${href.replace(/^http:/, "https:")})`;
} });
const SUPER = { "-": "⁻", "−": "⁻", "+": "⁺", ...Object.fromEntries([..."⁰¹²³⁴⁵⁶⁷⁸⁹"].map((c, i) => [i, c])) };
td.addRule("superscript", { filter: "sup", replacement: (text) => {
  const marks = [...text.replace(/\\/g, "")];
  return marks.every((c) => SUPER[c]) ? marks.map((c) => SUPER[c]).join("") : text;
} });
td.addRule("lineBreak", { filter: "br", replacement: () => "\n\n" });
td.addRule("strike", { filter: ["s", "del", "strike"], replacement: (text) => `~~${text}~~` });
// Turndown escapes defensively. These marks mean nothing special where they stand here.
const relax = (md) => md.replace(/\\([\][_*])(?=\s|$)/g, "$1").replace(/(\S)\\_(\S)/g, "$1_$2").replace(/(?<!^)\\([-+=>])/gm, "$1").replace(/\\\[(?=[^\]]*\](?!\())/g, "[").replace(/(\[[^\]]*)\\\]/g, "$1]");
const decode = (html) => td.turndown(`<p>${html}</p>`).replace(/\\/g, "");
const toMarkdown = (html) => normalizeMarkdown(relax(td.turndown(html)).replace(/^((?:> ?)*\s*(?:-|\d+\.))\s+/gm, "$1 "));
/** Lists the site stored with empty lines between items read better without them. */
const tighten = (md) => md.replace(/^( *- [^\n]*)\n\n(?= *- )/gm, "$1\n").replace(/^(\d+\. [^\n]*)\n\n(?=\d+\. )/gm, "$1\n");

const load = (site, kind) => readdirSync(DIR).filter((f) => new RegExp(`^${site}-${kind}-\\d+\\.json$`).test(f)).flatMap((f) => JSON.parse(readFileSync(`${DIR}/${f}`, "utf8")).items);
const cache = {};
const site = (name) => (cache[name] ??= { answers: load(name, "answers"), revisions: load(name, "revisions"), comments: load(name, "comments") });
const nameOf = (user) => decode(user?.display_name ?? "a former member");
/** Summaries the site writes by itself, such as "added 12 characters in body", say nothing. */
const realSummary = (text) => {
  const clean = text ? decode(text).replace(/\s+/g, " ").replace(/ (?:\/\/|See) https?:\S+$/, "").trim() : "";
  if (/stackexchange\.com|commonmark|mathjax|\bOP\b|keep alive/i.test(clean)) return null; // about the old site, not the text
  return !clean || /^(added|deleted|edited|rollback|post (made|un)|\[?edit removed|improved formatting)/i.test(clean) && /characters|body|title|rollback|community|removed during/i.test(clean) ? null : clean.slice(0, 200);
};

const swap = (text, from, to) => typeof from === "string" ? text.replaceAll(from, to) : text.replace(new RegExp(from.source, [...new Set(`${from.flags}g`)].join("")), to);

function versionsOf(raw, repairs) {
  const all = raw.filter((r) => r.body).sort((a, b) => a.revision_number - b.revision_number)
    .map((r) => ({ body: tighten(normalizeMarkdown(repairs.reduce((text, [from, to]) => swap(text, from, to), toMarkdown(r.body)))), summary: realSummary(r.comment), by: nameOf(r.user) }))
    .filter((r) => !r.body.includes("![")) // text only, so a version with a picture has no place here
    .filter((r, i, list) => i === 0 || r.body !== list[i - 1].body);
  if (all.length <= MAX_VERSIONS) return all;
  // Keep the first, the last and the biggest steps in between.
  const middle = all.slice(1, -1).map((r, i) => ({ i: i + 1, size: Object.values(diffStats(all[i].body, r.body)).reduce((a, b) => a + b) + (r.summary ? 40 : 0) }))
    .sort((a, b) => b.size - a.size).slice(0, MAX_VERSIONS - 2).map((r) => r.i);
  return [0, ...middle.sort((a, b) => a - b), all.length - 1].map((i) => all[i])
    .filter((r, i, list) => i === 0 || r.body !== list[i - 1].body); // an edit and its rollback can become neighbours
}

/** Rebuilds the thread from "reply to user": the answer goes under that person's latest earlier comment. */
function threadOf(comments, chosen, repairs) {
  const seen = [], under = new Map(chosen.filter(Array.isArray)), ids = new Set(chosen.flatMap((c) => Array.isArray(c) ? c[0] : c));
  return comments.filter((c) => ids.has(c.comment_id)).map((c) => {
    const body = repairs.reduce((text, [from, to]) => swap(text, from, to), normalizeMarkdown(relax(td.turndown(c.body)).replace(/^@[\p{L}\d._-]+[,:]?\s*/u, "").replace(/^[-–>:,\s]+(?=\S)/, "").replace(/\s@[\p{L}\d._-]+(?=[\s,.:;!?]|$)/gu, "")));
    const target = under.has(c.comment_id) ? seen.find((s) => s.ref === String(under.get(c.comment_id))) : c.reply_to_user && [...seen].reverse().find((s) => s.userId === c.reply_to_user.user_id);
    const item = { ref: String(c.comment_id), parent: target?.ref ?? null, by: nameOf(c.owner), userId: c.owner?.user_id, body: body[0]?.toUpperCase() + body.slice(1), at: c.creation_date };
    seen.push(item);
    return item;
  });
}

const LICENSE_URL = { "CC BY-SA 2.5": "https://creativecommons.org/licenses/by-sa/2.5/", "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/", "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/", "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/" };
const problems = [];

const corpus = POSTS.map((pick) => {
  const slug = pick.slug ?? `${pick.site}-${pick.id}`;
  const fix = FIXES[slug] ?? {};
  let title, versions, comments, source, owner = "18F";
  if (pick.raw) {
    ({ title, versions, source } = fix);
    comments = [];
  } else {
    const { answers, revisions, comments: all } = site(pick.site);
    const answer = answers.find((a) => a.answer_id === pick.id);
    title = fix.title ?? decode(answer.title);
    versions = versionsOf(revisions.filter((r) => r.post_id === pick.id), fix.replace ?? []);
    comments = threadOf(all.filter((c) => c.post_id === pick.id).sort((a, b) => a.creation_date - b.creation_date), COMMENTS[slug] ?? [], fix.replace ?? []);
    owner = nameOf(answer.owner);
    source = {
      sourceName: `${SITES[pick.site]} Stack Exchange`, originalTitle: decode(answer.title), originalUrl: `https://${pick.site}.stackexchange.com/a/${pick.id}`,
      originalAuthors: [owner],
      originalEditors: [...new Set(versions.slice(1).map((v) => v.by))].filter((n) => n !== owner),
      originalCommenters: [...new Set(comments.map((c) => c.by))],
      originalDate: new Date(answer.creation_date * 1000).toISOString().slice(0, 10),
      licenseId: answer.content_license, licenseUrl: LICENSE_URL[answer.content_license],
      adaptationNote: `${fix.replace ? "Converted to Markdown, with a few words adjusted" : "Converted to Markdown"}. Some versions and comments left out. Shown here under demo accounts, not by the original authors.`,
    };
  }
  versions.forEach((v, i) => checkMarkdown(v.body).forEach((issue) => problems.push(`${slug} v${i + 1}: ${issue.code} at line ${issue.line}`)));
  comments.forEach((c) => checkMarkdown(c.body, COMMENT_BODY_MAX).forEach((issue) => problems.push(`${slug} comment ${c.ref}: ${issue.code}`)));
  versions.forEach((v, i) => /\$[^$\n]*[\\^][^$\n]*\$/.test(v.body) && problems.push(`${slug} v${i + 1}: formula`));
  if (COMMENTS[slug]?.length !== undefined && COMMENTS[slug].length !== comments.length) problems.push(`${slug}: chosen comments not found`);
  if (!source?.licenseUrl) problems.push(`${slug}: no licence`);
  if (versions.some((v, i) => i && v.body === versions[i - 1].body)) problems.push(`${slug}: two equal versions in a row`);
  const { author, hoursAgo, freshEdit, reactions, trash = null } = pick;
  return { slug, author, owner, hoursAgo, freshEdit, reactions, title, versions, comments, trash, source };
});

const posts = castAll(corpus);
const users = CAST.map(({ username, name, joined, bio }) => ({ username, name, email: `${username.split("_")[0]}@palimpsest.local`, joined, bio }));
writeFileSync(process.env.SEED_OUT ?? "data/seed/corpus.json", `${JSON.stringify({ version: 1, password: DEMO_PASSWORD, users, posts }, null, 1)}
`);
console.log(`${corpus.length} posts, ${corpus.reduce((n, p) => n + p.versions.length, 0)} versions, ${corpus.reduce((n, p) => n + p.comments.length, 0)} comments`);
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
