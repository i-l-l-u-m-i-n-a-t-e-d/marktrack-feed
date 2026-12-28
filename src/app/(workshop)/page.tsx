import Link from "next/link";
import { Suspense } from "react";
import { read } from "@/db";
import { getSession } from "@/lib/auth/session";
import { getFeedPage } from "@/lib/feed/queries";
import { Markdown } from "@/lib/markdown/Markdown";

export default function Page() {
  return <main><h1>Palimpsest</h1><Suspense fallback={<p>Loading…</p>}><Feed /></Suspense></main>;
}

async function Feed() {
  const viewer = await getSession();
  const { items } = await read((db) => getFeedPage(db, { view: "feed", viewerId: viewer?.id ?? null }));
  return (
    <>
      <p>{viewer ? `Signed in as ${viewer.name}` : <Link href="/login">Log in</Link>}</p>
      {items.length === 0 && <p>No posts yet.</p>}
      {items.map((post) => (
        <article key={post.id}>
          <h2>{post.title}</h2>
          <p><Link href={`/@${post.author.username}`}>{post.author.name}</Link> · v{post.version}</p>
          <Markdown>{post.bodyMarkdown}</Markdown>
        </article>
      ))}
    </>
  );
}
