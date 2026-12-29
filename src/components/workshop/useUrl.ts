"use client";
import { useQueryStates } from "nuqs";
import { useMemo } from "react";
import { urlState } from "@/lib/url-state";
import type { FeedView } from "@/types/feed";

/** Reads and changes the address without asking the server for the page again. */
export function useUrl() {
  const [url, set] = useQueryStates(urlState);
  const go = useMemo(() => ({
    /** Opening something is a step the Back button undoes. */
    panel: (post: string, tab: "history" | "comments", compare?: { from: number; to: number }) => set({ post, tab, from: compare?.from ?? null, to: compare?.to ?? null, mode: null }, { history: "push" }),
    closePanel: () => set({ post: null, tab: null, from: null, to: null }, { history: "push" }),
    compare: (from: number, to: number) => set({ from, to }, { history: "replace" }),
    open: (post: string) => set({ post, tab: null, from: null, to: null, mode: null }, { history: "push" }),
    edit: (post: string) => set({ post, mode: "edit" }, { history: "push" }),
    create: () => set({ mode: "new", post: null, tab: null, from: null, to: null }, { history: "push" }),
    closeEditor: () => set((now) => ({ mode: null, post: now.tab ? now.post : null }), { history: "replace" }),
    view: (view: FeedView) => set({ view, q: null, post: null, tab: null, from: null, to: null, mode: null }, { history: "push", scroll: true }),
    search: (q: string) => set({ q: q || null }, { history: "replace", throttleMs: 300 }),
  }), [set]);
  return { url, go };
}
