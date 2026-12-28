"use client";
import { IconPlus, IconSearch, IconX } from "@tabler/icons-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { EditorFrame } from "@/components/editor/EditorFrame";
import { PostEditor } from "@/components/editor/PostEditor";
import { PostCard } from "@/components/post/PostCard";
import { Button } from "@/components/ui/button";
import { Inspector } from "@/components/workshop/Inspector";
import { useUrl } from "@/components/workshop/useUrl";
import { useSignedIn, ViewerProvider } from "@/components/workshop/viewer";
import type { CurrentUser } from "@/lib/auth/types";
import { api, ApiError } from "@/lib/client-api";
import { keys } from "@/lib/feed-cache";
import type { FeedPage, FeedView, PostCard as Post } from "@/types/feed";
import type { RecentEdit } from "@/types/post";
import { FeedSkeleton } from "./FeedSkeleton";
import { LatestEdits } from "./LatestEdits";

export interface WorkshopData {
  viewer: CurrentUser | null;
  view: FeedView;
  q: string;
  page: FeedPage;
  recent: RecentEdit[];
  /** The post named in the address. null: there is no such post. */
  linked: Post | null | undefined;
  linkedId: string | null;
}

const HEADINGS: Record<FeedView, { title: string; about: string; empty: string }> = {
  feed: { title: "Feed", about: "Anyone can edit any post. Every change is signed and can be undone.", empty: "Nothing here yet. Write the first post." },
  "co-edited": { title: "Co-edited", about: "Posts that more than one person has worked on, latest change first.", empty: "No post has been edited by a second person yet." },
  trash: { title: "Trash", about: "Nothing is gone for good. Anyone can restore a post, with its history and comments.", empty: "Trash is empty." },
};

export function Workshop(data: WorkshopData) {
  return <ViewerProvider value={data.viewer}><Columns {...data} /></ViewerProvider>;
}

function Columns(data: WorkshopData) {
  const { url, go } = useUrl();
  const signedIn = useSignedIn();
  const { view, q, post: postId } = url;
  const heading = HEADINGS[view];

  const feed = useInfiniteQuery({
    queryKey: keys.feed(view, q),
    queryFn: ({ pageParam, signal }) => api<FeedPage>(`/feed?${new URLSearchParams({ view, ...(q && { q }), ...(pageParam && { cursor: pageParam }) })}`, { signal }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    ...(view === data.view && q === data.q && { initialData: { pages: [data.page], pageParams: [null] } }),
  });
  // A page can shift while someone reads, so the same post may arrive twice.
  const posts = useMemo(() => [...new Map(feed.data?.pages.flatMap((p) => p.items).map((p) => [p.id, p])).values()], [feed.data]);
  const inFeed = posts.find((p) => p.id === postId);

  const single = useQuery({
    queryKey: keys.post(postId ?? ""), enabled: postId !== null && !inFeed && !feed.isPending,
    queryFn: ({ signal }) => api<Post>(`/posts/${postId}`, { signal }).catch((error) => { if (error instanceof ApiError && error.status === 404) return null; throw error; }),
    ...(postId !== null && postId === data.linkedId && data.linked !== undefined && { initialData: data.linked }),
  });
  // A post opened from a link or from "Latest edits" is shown on top when the list does not have it.
  const [pinned, setPinned] = useState(data.linked && !data.page.items.some((p) => p.id === data.linkedId) ? data.linkedId : null);
  const outside = postId !== null && !inFeed ? single.data : undefined;
  if (postId === null && pinned !== null) setPinned(null);
  else if (outside && pinned !== outside.id) setPinned(outside.id);

  useScrollToPost(postId, Boolean(inFeed || outside));
  const create = () => signedIn(() => void go.create(), { mode: "new" });

  return (
    <>
      <main id="content" tabIndex={-1} className="min-w-0 pt-6 pb-24 outline-none lg:pt-10">
        <header>
          <div className="flex items-center justify-between gap-4">
            <h1 className="font-serif text-[1.75rem] leading-9 font-semibold">{heading.title}</h1>
            {view === "feed" && url.mode !== "new" && <Button onClick={create}><IconPlus stroke={1.75} aria-hidden />New post</Button>}
          </div>
          <p className="mt-1 text-pretty text-muted-foreground">{heading.about}</p>
          <SearchBox q={q} onSearch={(next) => void go.search(next)} label={view === "trash" ? "Search Trash" : "Search posts"} />
        </header>

        {url.mode === "new" && data.viewer && <section aria-label="New post" className="border-b border-border py-8"><EditorFrame title="New post" onClose={() => void go.closeEditor()}><PostEditor post={null} onClose={() => void go.closeEditor()} /></EditorFrame></section>}
        {postId !== null && single.data === null && !inFeed && (
          <p role="status" className="mt-6 flex items-center justify-between gap-3 rounded-md bg-surface-subtle px-3 py-2">This post does not exist. <Button variant="link" size="inline" onClick={() => void go.closePanel()}>Dismiss</Button></p>
        )}

        <section aria-label={heading.title} aria-busy={feed.isFetching} className="divide-y divide-border">
          {outside && <PostCard key={`linked-${outside.id}`} post={outside} startOpen />}
          {posts.map((post) => <PostCard key={post.id} post={post} startOpen={post.id === data.linkedId} />)}
        </section>

        {feed.isPending ? <FeedSkeleton />
          : feed.isError && !posts.length ? <Problem message={feed.error.message} retry={() => void feed.refetch()} />
          : !posts.length ? <Empty q={q} text={heading.empty} onClear={() => void go.search("")} />
          : <FeedEnd feed={feed} />}
      </main>
      <Inspector post={inFeed ?? outside ?? null} idle={<LatestEdits initial={data.recent} />} />
    </>
  );
}

function FeedEnd({ feed }: { feed: { hasNextPage: boolean; isFetchingNextPage: boolean; isFetchNextPageError: boolean; error: Error | null; fetchNextPage: () => Promise<unknown> } }) {
  if (feed.isFetchNextPageError) return <Problem message={feed.error?.message ?? "Older posts did not load."} retry={() => void feed.fetchNextPage()} />;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border pt-8 text-muted-foreground">
      {feed.hasNextPage
        ? <><p>You’re all caught up.</p><Button variant="outline" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>{feed.isFetchingNextPage ? "Loading…" : "Show older"}</Button></>
        : <p>That’s everything.</p>}
    </div>
  );
}

function Problem({ message, retry }: { message: string; retry: () => void }) {
  return <div role="alert" className="py-10"><p>{message}</p><Button variant="outline" className="mt-3" onClick={retry}>Try again</Button></div>;
}

function Empty({ q, text, onClear }: { q: string; text: string; onClear: () => void }) {
  return (
    <div className="py-14">
      <p className="font-serif text-read">{q ? <>No posts match “{q}”.</> : text}</p>
      {q && <Button variant="outline" className="mt-4" onClick={onClear}>Clear search</Button>}
    </div>
  );
}

function SearchBox({ q, onSearch, label }: { q: string; onSearch: (q: string) => void; label: string }) {
  const [text, setText] = useState(q);
  const [seen, setSeen] = useState(q);
  // Back, or "Clear search", changes the address from outside.
  if (q !== seen) { setSeen(q); if (q !== text.trim()) setText(q); }
  const change = (next: string) => { setText(next); setSeen(next.trim()); onSearch(next.trim()); };
  return (
    <search className="relative mt-5 block border-b border-border">
      <IconSearch size={17} stroke={1.5} aria-hidden className="pointer-events-none absolute top-1/2 left-0 -translate-y-1/2 text-subtle-foreground" />
      <input id="search" type="search" value={text} onChange={(e) => change(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { change(""); e.currentTarget.blur(); } }} aria-label={label} placeholder={label} maxLength={200} autoComplete="off" enterKeyHint="search"
        className="h-10 w-full bg-transparent pr-9 pl-7 text-base outline-none placeholder:text-subtle-foreground md:text-ui pointer-coarse:h-12 [&::-webkit-search-cancel-button]:hidden" />
      {text && <Button variant="ghost" size="icon-sm" className="absolute top-1/2 right-0 -translate-y-1/2" onClick={() => change("")} aria-label="Clear search"><IconX stroke={1.5} aria-hidden /></Button>}
    </search>
  );
}

/** Brings the post into view when the address names a new one, but leaves a post that is already visible where it is. */
function useScrollToPost(id: string | null, ready: boolean) {
  const done = useRef<string | null>(null);
  useEffect(() => {
    if (!id) { done.current = null; return; }
    if (!ready || done.current === id) return;
    done.current = id;
    const card = document.getElementById(`post-${id}`);
    if (!card) return;
    const { top, bottom } = card.getBoundingClientRect();
    if (bottom < 80 || top > window.innerHeight - 120) card.scrollIntoView({ block: "start" });
  }, [id, ready]);
}
