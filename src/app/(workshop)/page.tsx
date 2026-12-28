import { Suspense } from "react";
import { z } from "zod";
import { FeedSkeleton } from "@/components/feed/FeedSkeleton";
import { Workshop } from "@/components/feed/Workshop";
import { read } from "@/db";
import { getSession } from "@/lib/auth/session";
import { getFeedPage, getPostCard } from "@/lib/feed/queries";
import { getRecentEdits } from "@/lib/posts/history";
import { loadUrlState } from "@/lib/url-state";

export default function Page({ searchParams }: PageProps<"/">) {
  return <Suspense fallback={<main id="content" className="pt-28"><FeedSkeleton /></main>}><Feed searchParams={searchParams} /></Suspense>;
}

async function Feed({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const [{ view, q, post }, viewer] = await Promise.all([loadUrlState(searchParams), getSession()]);
  const viewerId = viewer?.id ?? null, query = q.slice(0, 200);
  const known = post !== null && z.uuid().safeParse(post).success;
  const [page, recent, linked] = await Promise.all([
    read((db) => getFeedPage(db, { view, query, viewerId })),
    read((db) => getRecentEdits(db)),
    known ? read((db) => getPostCard(db, post, viewerId)) : post === null ? undefined : null,
  ]);
  return <Workshop viewer={viewer} view={view} q={query} page={page} recent={recent} linked={linked} linkedId={post} />;
}
