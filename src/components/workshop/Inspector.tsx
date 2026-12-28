"use client";
import { IconX } from "@tabler/icons-react";
import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { CommentsPanel } from "@/components/comments/CommentsPanel";
import { HistoryPanel } from "@/components/history/HistoryPanel";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { postLabel } from "@/lib/post-label";
import type { PostCard } from "@/types/feed";
import { useMedia } from "./useMedia";
import { useUrl } from "./useUrl";

const TABS = [["history", "History"], ["comments", "Comments"]] as const;

/** History and comments of one post: a column next to the text on wide screens, a drawer everywhere else. */
export function Inspector({ post, idle }: { post: PostCard | null; idle: React.ReactNode }) {
  const { url, go } = useUrl();
  const wide = useMedia("(min-width: 80rem)"), phone = useMedia("(max-width: 47.99rem)");
  const open = post !== null && url.tab !== null;

  if (wide === false) return (
    <Drawer open={open} onOpenChange={(next) => { if (!next) void go.closePanel(); }} swipeDirection={phone ? "down" : "right"} showSwipeHandle={phone === true}>
      <DrawerContent className={phone ? "[--drawer-content-height:88dvh]!" : "[--drawer-content-width:min(28rem,85vw)]!"}>
        {post && url.tab && <Panel post={post} title={(label) => <DrawerTitle className="font-serif text-[1.0625rem] leading-6 text-pretty"><span className="line-clamp-2">{label}</span></DrawerTitle>} />}
      </DrawerContent>
    </Drawer>
  );
  return (
    <aside aria-label={open ? "Post details" : "Latest edits"} className="sticky top-0 hidden h-dvh xl:flex">
      <Resizer />
      <div className="flex min-w-0 flex-1 flex-col border-l border-border">
        {open && wide ? <Panel post={post} title={(label) => <h2 className="font-serif text-[1.0625rem] leading-6 font-semibold text-pretty"><span className="line-clamp-2">{label}</span></h2>} /> : <div className="overflow-y-auto pt-10 pl-6">{idle}</div>}
      </div>
    </aside>
  );
}

function Panel({ post, title }: { post: PostCard; title: (label: string) => React.ReactNode }) {
  const { url, go } = useUrl();
  const tab = url.tab!;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [post.id, tab]);
  return (
    <>
      <header className="shrink-0 border-b border-border px-4 pt-3 xl:pt-5 xl:pr-2 xl:pl-6">
        <div className="flex items-start justify-between gap-3">
          {title(postLabel(post))}
          <Button variant="ghost" size="icon-sm" onClick={() => void go.closePanel()} aria-label="Close" className="-mt-1"><IconX stroke={1.5} aria-hidden /></Button>
        </div>
        <nav aria-label="Post details" className="mt-2 flex gap-5">
          {TABS.map(([key, name]) => (
            <button key={key} type="button" aria-current={tab === key ? "true" : undefined} onClick={() => void go.panel(post.id, key)}
              className="-mb-px h-9 border-b-2 border-transparent text-muted-foreground hover:text-foreground aria-current:border-foreground aria-current:font-medium aria-current:text-foreground pointer-coarse:h-11">
              {name} <span className="nums text-meta font-normal text-muted-foreground">{key === "history" ? post.version : post.commentCount}</span>
            </button>
          ))}
        </nav>
      </header>
      <div ref={scroller} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 pb-[max(2rem,env(safe-area-inset-bottom))] outline-none xl:pr-3 xl:pl-6">
        {tab === "history" ? <HistoryPanel post={post} /> : <CommentsPanel post={post} />}
      </div>
    </>
  );
}

const MIN = 320, MAX = 640, STEP = 24;
const store = (width: number) => { try { localStorage.setItem("inspector", String(width)); } catch { /* private browsing: the width lasts for this visit */ } };
const read = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue("--inspector")) || 384;
function apply(width: number) {
  const next = Math.round(Math.min(MAX, Math.max(MIN, width)));
  document.documentElement.style.setProperty("--inspector", `${next}px`);
  return next;
}

/** Drag, or use the arrow keys. The theme script restores the width before the first paint. */
function Resizer() {
  const ref = useRef<HTMLDivElement>(null);
  const announce = useCallback((width: number) => ref.current?.setAttribute("aria-valuenow", String(width)), []);
  useEffect(() => announce(read()), [announce]);
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const start = e.clientX, from = read(), target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const move = (m: globalThis.PointerEvent) => announce(apply(from + start - m.clientX));
    const end = () => { target.removeEventListener("pointermove", move); store(read()); };
    target.addEventListener("pointermove", move);
    target.addEventListener("lostpointercapture", end, { once: true });
  };
  return (
    <div ref={ref} role="separator" aria-orientation="vertical" aria-label="Resize the side panel" aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={384} tabIndex={0} onPointerDown={drag}
      onKeyDown={(e) => { const by = e.key === "ArrowLeft" ? STEP : e.key === "ArrowRight" ? -STEP : 0; if (by) { e.preventDefault(); const next = apply(read() + by); announce(next); store(next); } }}
      className="group/resize absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none outline-none">
      <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-transparent transition-colors group-hover/resize:bg-foreground group-focus-visible/resize:w-0.5 group-focus-visible/resize:bg-ring" />
    </div>
  );
}
