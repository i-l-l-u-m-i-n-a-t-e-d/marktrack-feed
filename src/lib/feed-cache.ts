// The feed as the browser knows it. Every change goes through here, so a card looks the same wherever it is shown.
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { FeedPage, FeedView, PostCard } from "@/types/feed";

export const keys = {
  feed: (view: FeedView, q: string) => ["feed", view, q] as const,
  post: (id: string) => ["post", id] as const,
  history: (id: string) => ["history", id] as const,
  version: (id: string, n: number) => ["version", id, n] as const,
  comments: (id: string) => ["comments", id] as const,
  reactors: (id: string) => ["reactors", id] as const,
  activity: ["activity"] as const,
};

type Pages = InfiniteData<FeedPage, string | null>;
const viewOf = (key: readonly unknown[]) => key[1] as FeedView;

function eachList(client: QueryClient, change: (items: PostCard[], view: FeedView, page: number) => PostCard[]) {
  for (const [key, data] of client.getQueriesData<Pages>({ queryKey: ["feed"] })) {
    if (data) client.setQueryData<Pages>(key, { ...data, pages: data.pages.map((page, i) => ({ ...page, items: change(page.items, viewOf(key), i) })) });
  }
}

export function findCard(client: QueryClient, id: string): PostCard | undefined {
  const single = client.getQueryData<PostCard | null>(keys.post(id));
  if (single) return single;
  for (const [, data] of client.getQueriesData<Pages>({ queryKey: ["feed"] })) {
    const found = data?.pages.flatMap((p) => p.items).find((p) => p.id === id);
    if (found) return found;
  }
}

export const loadedCards = (client: QueryClient): PostCard[] =>
  [...new Map(client.getQueriesData<Pages>({ queryKey: ["feed"] }).flatMap(([, data]) => data?.pages.flatMap((p) => p.items) ?? []).map((p) => [p.id, p])).values()];

/** Changes a card in place, for counters and reactions. */
export function patchCard(client: QueryClient, id: string, change: (card: PostCard) => PostCard) {
  eachList(client, (items) => items.map((item) => (item.id === id ? change(item) : item)));
  client.setQueryData<PostCard | null>(keys.post(id), (card) => (card ? change(card) : card));
}

/** Puts a card fresh from the server everywhere it belongs, and takes it out of where it no longer does. */
export function applyCard(client: QueryClient, card: PostCard) {
  const belongs = (view: FeedView) => (view === "trash") === (card.trashed !== null);
  eachList(client, (items, view) => (belongs(view) ? items.map((item) => (item.id === card.id ? card : item)) : items.filter((item) => item.id !== card.id)));
  client.setQueryData(keys.post(card.id), card);
  // Lists that are not on screen pick up the new order when they are opened again.
  void client.invalidateQueries({ queryKey: ["feed"], refetchType: "none" });
  void client.invalidateQueries({ queryKey: keys.history(card.id) });
  void client.invalidateQueries({ queryKey: keys.activity });
}

export function addCard(client: QueryClient, card: PostCard) {
  eachList(client, (items, view, page) => (view === "feed" && page === 0 ? [card, ...items] : items));
  client.setQueryData(keys.post(card.id), card);
}
