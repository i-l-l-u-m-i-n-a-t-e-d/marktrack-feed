"use client";
import { IconArrowsExchange, IconBulb, IconMoodPlus, IconPencilExclamation, IconQuote, IconRosetteDiscountCheck, type Icon } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/client-api";
import { keys } from "@/lib/feed-cache";
import { REACTIONS, type ReactionKind } from "@/lib/reactions/catalog";
import { earlierTotal, reactionTotal } from "@/lib/reactions/state";
import { cn } from "@/lib/utils";
import type { PostCard } from "@/types/feed";
import type { Reactor } from "@/types/post";
import { useReactions } from "./useReactions";

const ICONS: Record<ReactionKind, Icon> = {
  exemplary: IconRosetteDiscountCheck, well_sourced: IconQuote, changed_mind: IconArrowsExchange, new_angle: IconBulb, needs_edit: IconPencilExclamation,
};

const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export function ReactionBar({ post, open, setOpen, onCompare }: { post: PostCard; open: boolean; setOpen: (open: boolean) => void; onCompare: (fromVersion: number) => void }) {
  const toggle = useReactions(post);
  const total = reactionTotal(post.reactions);
  const readOnly = post.trashed !== null;
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Reactions">
      {REACTIONS.map(({ kind, label, meaning }) => {
        const r = post.reactions.find((x) => x.kind === kind)!;
        const count = r.current + r.earlier;
        if (!count) return null;
        const Glyph = ICONS[kind];
        return (
          <Tooltip key={kind}>
            <TooltipTrigger
              render={<button type="button" disabled={readOnly} aria-pressed={r.mine !== null} aria-label={`${label}, ${people(count)}`} onClick={() => toggle(kind)}
                className={cn(
                  "nums inline-flex h-7 items-center gap-1 rounded-md border border-transparent bg-reaction-bg px-2 text-meta text-reaction-fg transition-colors hover:border-border-strong pointer-coarse:h-11 pointer-coarse:px-3",
                  r.mine !== null && "border-reaction-active-border bg-reaction-active-bg text-reaction-active-fg",
                  r.mine !== null && r.mine < post.version && "border-dashed",
                )} />}
            >
              <Glyph size={15} stroke={1.5} aria-hidden /> {count}
            </TooltipTrigger>
            <TooltipContent className="max-w-60"><strong className="font-semibold">{label}.</strong> {meaning}</TooltipContent>
          </Tooltip>
        );
      })}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-7 px-2 text-meta")} aria-label={total ? (readOnly ? "See who reacted" : "React, or see who reacted") : undefined}>
          <IconMoodPlus size={16} stroke={1.5} aria-hidden />{total === 0 && (readOnly ? "No reactions" : "React")}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-84 max-w-[calc(100vw-2rem)] gap-0 p-1.5">
          <ReactionList post={post} toggle={toggle} readOnly={readOnly} onCompare={(from) => { setOpen(false); onCompare(from); }} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function ReactionList({ post, toggle, readOnly, onCompare }: { post: PostCard; toggle: (kind: ReactionKind) => void; readOnly: boolean; onCompare: (from: number) => void }) {
  const total = reactionTotal(post.reactions), earlier = earlierTotal(post.reactions);
  const { data } = useQuery({ queryKey: keys.reactors(post.id), queryFn: ({ signal }) => api<Reactor[]>(`/posts/${post.id}/reactions`, { signal }), enabled: total > 0 });
  const oldest = data?.length ? Math.min(...data.map((r) => r.version)) : null;
  return (
    <>
      <ul>
        {REACTIONS.map(({ kind, label, meaning }) => {
          const r = post.reactions.find((x) => x.kind === kind)!;
          const Glyph = ICONS[kind];
          const names = data?.filter((x) => x.kind === kind).map((x) => x.user.name) ?? [];
          return (
            <li key={kind}>
              <button type="button" disabled={readOnly} aria-pressed={r.mine !== null} onClick={() => toggle(kind)}
                className="grid w-full grid-cols-[1.25rem_1fr_auto] gap-x-2 rounded-md px-2 py-1.5 text-start transition-colors enabled:hover:bg-surface-hover aria-pressed:bg-reaction-active-bg aria-pressed:text-reaction-active-fg">
                <Glyph size={18} stroke={1.5} aria-hidden className="mt-px" />
                <span className="font-medium">{label}</span>
                <span className="nums text-meta">{r.current + r.earlier || ""}</span>
                <span className="col-start-2 text-meta text-muted-foreground">{meaning}</span>
                {names.length > 0 && <span className="col-start-2 text-meta">{names.slice(0, 3).join(", ")}{names.length > 3 && ` and ${names.length - 3} more`}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {earlier > 0 && (
        <p className="mt-1 border-t px-2 pt-2 pb-1 text-meta text-muted-foreground">
          {earlier === total ? (total === 1 ? "This reaction was" : "These reactions were") : `${earlier} of these reactions ${earlier === 1 ? "was" : "were"}`} to an earlier version.{" "}
          {oldest !== null && oldest < post.version && <button type="button" className="text-accent-ink underline underline-offset-3" onClick={() => onCompare(oldest)}>See what changed</button>}
        </p>
      )}
    </>
  );
}
