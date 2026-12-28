"use client";
// Small parts shared by cards, panels and profiles.
import Link from "next/link";
import type { PublicAuthor } from "@/lib/auth/types";
import { cn } from "@/lib/utils";

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31_536_000], ["month", 2_592_000], ["week", 604_800], ["day", 86_400], ["hour", 3_600], ["minute", 60]];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "always", style: "narrow" });
const absolute = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });

export function ago(iso: string, now = Date.now()) {
  const seconds = (Date.parse(iso) - now) / 1000;
  const step = STEPS.find(([, size]) => Math.abs(seconds) >= size);
  return step ? relative.format(Math.round(seconds / step[1]), step[0]) : "just now";
}

/** The server and the browser may disagree by a minute, which is fine. */
export function Ago({ at, className }: { at: string; className?: string }) {
  return <time dateTime={at} title={`${absolute.format(new Date(at))} UTC`} className={className} suppressHydrationWarning>{ago(at)}</time>;
}

export function Author({ author, className }: { author: PublicAuthor; className?: string }) {
  return <Link href={`/@${author.username}`} prefetch={false} className={cn("font-semibold text-foreground underline-offset-3 hover:underline", className)}>{author.name}</Link>;
}

/** A version number on a stack of sheets, one edge per version up to three. */
export function VersionMark({ version, className }: { version: number; className?: string }) {
  return <span className={cn("sheets inline-block px-1.5 font-mono text-meta leading-4.5 text-muted-foreground transition-colors", className)} data-depth={Math.min(3, version)}>v{version}</span>;
}

export function Delta({ added, removed }: { added: number; removed: number }) {
  return (
    <span className="nums whitespace-nowrap font-mono text-[0.75rem]">
      <span className="text-diff-add-fg"><span className="sr-only">Added </span>+{added}</span>{" "}
      <span className="text-diff-del-fg"><span className="sr-only">removed </span>−{removed}</span>
      <span className="sr-only"> characters</span>
    </span>
  );
}
