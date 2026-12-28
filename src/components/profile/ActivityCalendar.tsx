"use client";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

interface Day { day: string; edits: number; comments: number }
const LEVELS = ["bg-activity-0", "bg-activity-1", "bg-activity-2", "bg-activity-3", "bg-activity-4"];
const levelOf = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
const DAY = 86_400_000;
const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const describe = (d: Day) => (d.edits + d.comments === 0 ? "nothing" : [d.edits && plural(d.edits, "version"), d.comments && plural(d.comments, "comment")].filter(Boolean).join(", "));

/**
 * A year of work, one square a day, Monday on top. Point, tap or use the arrow keys to read a day.
 * The same numbers are in a table for screen readers.
 */
export function ActivityCalendar({ days, today }: { days: Day[]; today: string }) {
  const { weeks, months } = useMemo(() => {
    const byDay = new Map(days.map((d) => [d.day, d]));
    const end = Date.parse(today), weekday = (new Date(end).getUTCDay() + 6) % 7;
    const start = end - weekday * DAY - 52 * 7 * DAY;
    const all = Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => start + (w * 7 + d) * DAY).filter((t) => t <= end).map((t) => {
      const day = new Date(t).toISOString().slice(0, 10);
      return byDay.get(day) ?? { day, edits: 0, comments: 0 };
    }));
    return { weeks: all, months: all.map((w, i) => (i === 0 || w[0].day.slice(5, 7) !== all[i - 1][0].day.slice(5, 7) ? month.format(new Date(w[0].day)) : null)) };
  }, [days, today]);
  const flat = weeks.flat();
  const [selected, setSelected] = useState<Day | null>(null);
  const [focused, setFocused] = useState(flat.length - 1);
  const grid = useRef<HTMLDivElement>(null);
  const total = days.reduce((n, d) => n + d.edits + d.comments, 0);

  const move = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1, Home: -flat.length, End: flat.length }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = Math.min(flat.length - 1, Math.max(0, focused + step));
    setFocused(next);
    setSelected(flat[next]);
    grid.current?.querySelector<HTMLElement>(`[data-i="${next}"]`)?.focus();
  };

  return (
    <figure>
      {/* The newest weeks are the interesting ones, so a narrow screen starts at the right end. */}
      <div className="flex justify-end overflow-hidden">
        <div ref={grid} className="flex shrink-0 gap-[3px]" role="group" aria-label={`Activity over the last year: ${plural(total, "contribution")}. Use the arrow keys to read single days.`} onKeyDown={move} onPointerLeave={() => setSelected(null)}>
          {weeks.map((week, w) => (
            <div key={week[0].day} className="flex w-[9.4px] flex-col gap-[3px]">
              <span aria-hidden className="h-4 text-[0.6875rem] leading-3 whitespace-nowrap text-muted-foreground">{w < 51 && months[w] && !(w === 0 && months[1]) ? months[w] : ""}</span>
              {week.map((d, i) => {
                const index = w * 7 + i, n = d.edits + d.comments;
                return (
                  <button key={d.day} type="button" data-i={index} tabIndex={index === focused ? 0 : -1} aria-label={`${full.format(new Date(d.day))}: ${describe(d)}`}
                    onPointerEnter={() => setSelected(d)} onClick={() => { setFocused(index); setSelected(d); }} onFocus={() => setSelected(d)}
                    className={cn("h-[9.4px] w-full rounded-[2px] outline-offset-1 hover:outline-1 hover:outline-foreground", LEVELS[levelOf(n)])} />
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-meta text-muted-foreground">
        <span aria-live="polite">{selected ? <><span className="text-foreground">{full.format(new Date(selected.day))}</span>: {describe(selected)}</> : `${plural(total, "version")} and comments in the last year`}</span>
        <span className="flex items-center gap-1" aria-hidden>Less {LEVELS.map((c) => <span key={c} className={cn("size-[9.4px] rounded-[2px]", c)} />)} More</span>
      </figcaption>
      <table className="sr-only">
        <caption>Activity by day</caption>
        <thead><tr><th>Day</th><th>Versions saved</th><th>Comments</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.edits}</td><td>{d.comments}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
