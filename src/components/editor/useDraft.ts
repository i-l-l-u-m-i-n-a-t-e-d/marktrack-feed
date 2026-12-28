"use client";
import { useCallback, useState, useSyncExternalStore } from "react";

const memory = new Map<string, string>(); // used when localStorage is blocked, e.g. in private browsing
const listeners = new Set<() => void>();
const name = (key: string) => `draft:${key}`;

function read(key: string): string | null {
  try { return localStorage.getItem(name(key)); } catch { return memory.get(key) ?? null; }
}
function write(key: string, value: string | null) {
  try { if (value === null) localStorage.removeItem(name(key)); else localStorage.setItem(name(key), value); }
  catch { if (value === null) memory.delete(key); else memory.set(key, value); }
  listeners.forEach((notify) => notify());
}
const subscribe = (notify: () => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };

/** Puts back text that could not be sent, unless something new was typed in the meantime. */
export function giveBack(key: string, text: string) { if (read(key) === null) write(key, text); }

/** Unsent text survives closing the panel, a reload and a lost session. Key: "edit:<postId>" or "comment:<postId>:<parentId>". */
export function useDraft(key: string, initial: string) {
  const stored = useSyncExternalStore(subscribe, () => read(key), () => null);
  const [touched, setTouched] = useState(false);
  const change = useCallback((next: string) => { setTouched(true); write(key, next && next !== initial ? next : null); }, [key, initial]);
  const discard = useCallback(() => { setTouched(false); write(key, null); }, [key]);
  const value = stored ?? initial;
  return { value, change, discard, restored: stored !== null && !touched, dirty: value !== initial };
}
