import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache, Suspense } from "react";
import { Ago, Author, Delta, VersionMark } from "@/components/post/bits";
import { ActivityCalendar } from "@/components/profile/ActivityCalendar";
import { read } from "@/db";
import { postLabel } from "@/lib/post-label";
import { getActivity, getPerson, LIST_SIZE, listComments, listEdits, listPosts, PROFILE_TABS, type Person, type ProfileTab } from "@/lib/profile/queries";
import { feedHref } from "@/lib/url-state";

type Props = PageProps<"/u/[username]">;
const person = cache((username: string) => read((db) => getPerson(db, username)));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await person((await params).username.toLowerCase());
  return { title: found ? `${found.name} (@${found.username})` : "Nobody here" };
}

export default function Page(props: Props) {
  return (
    <main id="content" tabIndex={-1} className="min-w-0 pt-8 pb-24 outline-none lg:pt-10">
      <Suspense fallback={<ProfileSkeleton />}><Profile {...props} /></Suspense>
    </main>
  );
}

async function Profile({ params, searchParams }: Props) {
  const { username } = await params;
  if (username !== username.toLowerCase()) permanentRedirect(`/@${username.toLowerCase()}`);
  const wanted = (await searchParams).tab;
  const tab = PROFILE_TABS.find((t) => t === wanted) ?? "posts";
  const [found, activity, list] = await Promise.all([person(username), read((db) => getActivity(db, username)), lists[tab](username)]);
  if (!found) notFound();
  return (
    <>
      <h1 className="font-serif text-[2rem] leading-10 font-semibold text-balance">{found.name}</h1>
      <p className="mt-0.5 text-muted-foreground">@{found.username} · joined {new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(found.createdAt)}</p>
      {found.bio && <p className="mt-4 max-w-[34rem] font-serif text-read text-pretty">{found.bio}</p>}
      <div className="mt-8"><ActivityCalendar days={activity} today={new Date().toISOString().slice(0, 10)} /></div>
      <Tabs person={found} tab={tab} />
      {list ?? <p className="py-10 text-muted-foreground">{found.name.split(" ")[0]} {empty[tab]}</p>}
      {found.counts[tab] > LIST_SIZE && <p className="border-t border-border pt-4 text-meta text-muted-foreground">The latest {LIST_SIZE} of {found.counts[tab]}.</p>}
    </>
  );
}

const TITLES: Record<ProfileTab, string> = { posts: "Posts", edits: "Edits to others", comments: "Comments" };
const empty: Record<ProfileTab, string> = { posts: "has not written a post yet.", edits: "has not edited anyone else’s post yet.", comments: "has not commented yet." };

function Tabs({ person: { username, counts }, tab }: { person: Person; tab: ProfileTab }) {
  return (
    <nav aria-label="Contributions" className="mt-10 flex gap-6 border-b border-border">
      {PROFILE_TABS.map((t) => (
        <Link key={t} href={`/@${username}${t === "posts" ? "" : `?tab=${t}`}`} scroll={false} prefetch={false} aria-current={t === tab ? "page" : undefined}
          className="-mb-px flex h-10 items-center gap-1.5 border-b-2 border-transparent text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground pointer-coarse:h-12">
          {TITLES[t]} <span className="nums text-meta font-normal text-muted-foreground">{counts[t]}</span>
        </Link>
      ))}
    </nav>
  );
}

const entry = "font-serif text-[1.1875rem] leading-6.5 font-semibold text-pretty underline-offset-4 hover:underline";
const plain = (markdown: string) => markdown.replace(/\[([^\]]*)\]\([^)]*\)?/g, "$1").replace(/^\s*(?:[>#-]|\d+\.)\s+/gm, "").replace(/[*`~]/g, "").replace(/\s+/g, " ").trim();
const List = ({ children }: { children: React.ReactNode }) => <ol className="divide-y divide-border">{children}</ol>;

const lists: Record<ProfileTab, (username: string) => Promise<React.ReactNode>> = {
  async posts(username) {
    const rows = await read((db) => listPosts(db, username));
    return rows.length ? <List>{rows.map((p) => (
      <li key={p.id} className="py-5">
        <Link href={feedHref({ post: p.id })} prefetch={false} className={entry}>{postLabel(p)}</Link>
        {p.title && <p className="mt-1 line-clamp-2 text-muted-foreground">{plain(p.excerpt)}</p>}
        <p className="mt-2 flex items-center gap-2 text-meta text-muted-foreground"><VersionMark version={p.version} className="me-1" /><Ago at={p.at.toISOString()} /><span aria-hidden>·</span>{p.comments} {p.comments === 1 ? "comment" : "comments"}</p>
      </li>))}</List> : null;
  },
  async edits(username) {
    const rows = await read((db) => listEdits(db, username));
    return rows.length ? <List>{rows.map((e) => (
      <li key={`${e.id}-${e.version}`} className="py-5">
        <Link href={feedHref({ post: e.id, tab: "history", from: e.version - 1, to: e.version })} prefetch={false} className={entry}>{postLabel(e)}</Link>
        {e.summary && <p className="mt-1 text-pretty">{e.summary}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-meta text-muted-foreground"><VersionMark version={e.version} className="me-1" /><Ago at={e.at.toISOString()} /><span aria-hidden>·</span>post by <Author author={e.author} /> <Delta added={e.added} removed={e.removed} /></p>
      </li>))}</List> : null;
  },
  async comments(username) {
    const rows = await read((db) => listComments(db, username));
    return rows.length ? <List>{rows.map((c) => (
      <li key={c.id} className="py-5">
        <p className="line-clamp-4 font-serif text-[1rem] leading-6.5">{plain(c.body)}</p>
        <p className="mt-2 text-meta text-muted-foreground"><Ago at={c.at.toISOString()} /> on <Link href={feedHref({ post: c.postId, tab: "comments" })} prefetch={false} className="text-foreground underline decoration-border-strong underline-offset-3 hover:decoration-foreground">{postLabel({ title: c.title, excerpt: c.postExcerpt })}</Link></p>
      </li>))}</List> : null;
  },
};

function ProfileSkeleton() {
  return <div role="status" aria-label="Loading profile" className="motion-safe:animate-pulse"><div className="h-9 w-60 rounded-sm bg-surface-hover" /><div className="mt-3 h-4 w-44 rounded-sm bg-surface-subtle" /><div className="mt-6 h-5 w-4/5 rounded-sm bg-surface-subtle" /><div className="mt-9 h-24 w-full rounded-sm bg-surface-subtle" /></div>;
}
