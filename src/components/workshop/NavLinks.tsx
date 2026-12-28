"use client";
import { IconFeather, IconInfoCircle, IconStack2, IconTrash, type Icon } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";
import { feedHref } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import type { FeedView } from "@/types/feed";
import { useUrl } from "./useUrl";

const LINKS: { view: FeedView | null; label: string; icon: Icon }[] = [
  { view: "feed", label: "Feed", icon: IconFeather }, { view: "co-edited", label: "Co-edited", icon: IconStack2 }, { view: "trash", label: "Trash", icon: IconTrash }, { view: null, label: "About", icon: IconInfoCircle },
];

interface Props { layout: "side" | "row"; current?: FeedView | "about" | null; onView?: (view: FeedView) => void }

/** Plain links, so they open in a new tab and work before the script loads. */
export function NavList({ layout, current = null, onView }: Props) {
  const click = (view: FeedView) => (e: MouseEvent) => {
    if (!onView || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onView(view);
  };
  return (
    <ul className={layout === "side" ? "grid gap-0.5" : "flex gap-5 overflow-x-auto"}>
      {LINKS.map(({ view, label, icon: Glyph }) => (
        <li key={label}>
          <Link href={view ? feedHref({ view }) : "/about"} prefetch={false} onClick={view ? click(view) : undefined} aria-current={current === (view ?? "about") ? "page" : undefined}
            className={cn("flex items-center gap-2.5 text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground",
              layout === "side" ? "h-9 rounded-md px-2.5 hover:bg-surface-subtle aria-[current=page]:bg-surface-hover" : "h-11 border-b-2 border-transparent whitespace-nowrap aria-[current=page]:border-foreground")}>
            {layout === "side" && <Glyph size={18} stroke={1.5} aria-hidden />}{label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NavLinks({ layout }: { layout: Props["layout"] }) {
  const path = usePathname();
  const { url, go } = useUrl();
  return <NavList layout={layout} current={path === "/" ? url.view : path === "/about" ? "about" : null} onView={path === "/" ? (view) => { window.scrollTo(0, 0); void go.view(view); } : undefined} />;
}
