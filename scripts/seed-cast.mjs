// Hands the texts to the demo accounts and spreads them over eleven months.
// Everything is derived from the slug, so the same input always gives the same corpus.
import { CAST } from "../data/seed/cast.mjs";

const EVERY_KIND = ["exemplary", "well_sourced", "changed_mind", "new_angle", "needs_edit"];
const round = (n) => Math.round(n * 100) / 100;

function randomFrom(text) {
  let a = [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` moments between `from` and `to` hours ago, oldest first, crowded towards the start. */
function moments(random, count, from, to, bias) {
  const span = from - to;
  const points = Array.from({ length: count }, () => random() ** bias).sort((a, b) => a - b);
  return points.map((p, i) => from - span * ((i + 1) / (count + 1) * 0.35 + p * 0.65) * 0.97);
}

export function castAll(corpus) {
  const load = { edits: {}, talk: {}, reacts: {} };
  /** The least busy account for this kind of work, compared with how busy it should be. */
  const next = (work, taken) => {
    const free = CAST.filter((c) => !taken.has(c.username))
      .sort((a, b) => ((load[work][a.username] ?? 0) + 1) / a[work] - ((load[work][b.username] ?? 0) + 1) / b[work]);
    return free[0]?.username;
  };
  const count = (work, name) => { load[work][name] = (load[work][name] ?? 0) + 1; };

  return corpus.map(({ owner, versions, comments, trash, ...post }) => {
    const random = randomFrom(post.slug);
    const people = new Map([[owner, post.author]]);
    const busy = { edits: new Set([post.author]), talk: new Set([post.author]) };
    const personFor = (original, work) => {
      // One account per original person. With more people than accounts, an editor may also comment.
      if (!people.has(original)) people.set(original, next(work, new Set(people.values())) ?? next(work, busy[work]));
      const name = people.get(original);
      busy[work].add(name);
      count(work, name);
      return name;
    };
    const start = post.hoursAgo, end = trash?.hoursAgo ?? 0;

    const editTimes = moments(random, versions.length - 1, start, end, 2.4);
    if (post.freshEdit && editTimes.length) editTimes[editTimes.length - 1] = post.freshEdit;
    const cast = versions.map((v, i) => ({
      editor: i === 0 || v.by === owner ? post.author : personFor(v.by, "edits"),
      hoursAgo: round(i === 0 ? start : editTimes[i - 1]), summary: i === 0 ? null : v.summary, body: v.body,
    }));
    const versionAt = (hoursAgo) => cast.findLastIndex((v) => v.hoursAgo >= hoursAgo) + 1;

    const talkTimes = moments(random, comments.length, start, end, 1.5);
    if (post.freshEdit && talkTimes.length) talkTimes[talkTimes.length - 1] = Math.min(talkTimes.at(-1), post.freshEdit * 0.7);
    const talk = comments.map((c, i) => ({ ref: c.ref, parent: c.parent, author: personFor(c.by, "talk"), hoursAgo: round(talkTimes[i]), onVersion: versionAt(talkTimes[i]), body: c.body }));

    const reactions = [];
    const add = (kind, hoursAgo) => {
      const taken = new Set([post.author, ...reactions.filter((r) => r.kind === kind).map((r) => r.user)]);
      const free = CAST.filter((c) => !taken.has(c.username) && (c.likes.includes(kind) || random() < 0.4));
      if (!free.length) return;
      const once = new Set(reactions.map((r) => r.user));
      const user = free.sort((a, b) => ((load.reacts[a.username] ?? 0) + (once.has(a.username) ? 9 : 0)) / a.reacts - ((load.reacts[b.username] ?? 0) + (once.has(b.username) ? 9 : 0)) / b.reacts)[0].username;
      count("reacts", user);
      reactions.push({ user, kind, onVersion: versionAt(hoursAgo), hoursAgo: round(hoursAgo) });
    };
    const kinds = post.reactions?.kinds ?? (post.reactions?.all ? EVERY_KIND : null) ?? EVERY_KIND.filter((k) => k !== "needs_edit" || versions.length > 3).filter((k) => k !== "well_sourced" || versions.at(-1).body.includes("](http"));
    const total = post.reactions?.count ?? (trash ? 2 : 3 + Math.floor(random() * 4.3));
    const latest = cast.at(-1).hoursAgo;
    const times = Array.from({ length: total }, () => post.reactions?.earlierOnly
      ? latest + (start - latest) * (0.1 + random() * 0.8)
      : random() < 0.72 ? end + (latest - end) * (0.03 + random() * 0.9) : end + (start - end) * (0.03 + random() * 0.94)).sort((a, b) => b - a);
    times.forEach((time, i) => add(i < kinds.length && post.reactions?.all ? kinds[i] : kinds[Math.floor(random() * random() * kinds.length)], time));

    delete post.freshEdit; delete post.reactions;
    return { ...post, versions: cast, comments: talk, reactions, trash };
  });
}
