"use client";
import { useSyncExternalStore } from "react";

/** null while the server renders, because it cannot know. */
export function useMedia(query: string): boolean | null {
  return useSyncExternalStore(
    (notify) => { const list = window.matchMedia(query); list.addEventListener("change", notify); return () => list.removeEventListener("change", notify); },
    () => window.matchMedia(query).matches,
    () => null,
  );
}
