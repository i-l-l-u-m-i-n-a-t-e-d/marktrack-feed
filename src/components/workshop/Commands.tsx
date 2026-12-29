"use client";
import { loadPage } from "@/lib/client-api";
import { Autocomplete } from "@base-ui/react/autocomplete";
import { formatForDisplay, useHotkeys, useSuspendCharacterKeys, type RegisterableHotkey } from "@tanstack/react-hotkeys";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { currentCard, moveToCard, type CardActions } from "@/lib/actions/cards";
import { signOut } from "@/lib/auth/client";
import { loginHref } from "@/lib/auth/return-to";
import type { CurrentUser } from "@/lib/auth/types";
import { loadedCards } from "@/lib/feed-cache";
import { postLabel } from "@/lib/post-label";
import { undoLatest } from "@/lib/undo";
import { feedHref } from "@/lib/url-state";
import { useTheme } from "./Account";
import { useUrl } from "./useUrl";

interface Command { id: string; label: string; keys?: RegisterableHotkey; run: () => void; group: "This post" | "Go to" | "Do" | "Posts"; hint?: string; also?: string }

/** Opens from anywhere without passing state around. */
const OPEN = "palimpsest:commands";
export const openCommands = (what: "palette" | "help" = "palette") => window.dispatchEvent(new CustomEvent(OPEN, { detail: what }));

const useIsClient = () => useSyncExternalStore(() => () => {}, () => true, () => false);
/** Key names depend on the computer, so they appear once the browser is known. */
export function Keys({ keys }: { keys: RegisterableHotkey }) {
  const ready = useIsClient();
  if (!ready) return null;
  const chords = Array.isArray(keys) ? (keys as string[]) : [keys as string];
  return <span className="inline-flex gap-1">{chords.map((k, i) => <Kbd key={i}>{formatForDisplay(k as "Mod+K")}</Kbd>)}</span>;
}

export function Commands({ viewer }: { viewer: CurrentUser | null }) {
  const path = usePathname(), router = useRouter(), client = useQueryClient();
  const { url, go } = useUrl();
  const theme = useTheme();
  const onFeed = path === "/";
  const [open, setOpen] = useState<"palette" | "help" | null>(null);
  const [query, setQuery] = useState("");
  const [card, setCard] = useState<CardActions | null>(null);
  const [suspended, setSuspended] = useSuspendCharacterKeys();

  useEffect(() => { try { if (localStorage.getItem("single-keys") === "off") setSuspended(true); } catch { /* default: on */ } }, [setSuspended]);
  const toggleSingleKeys = () => { setSuspended(!suspended); try { localStorage.setItem("single-keys", suspended ? "on" : "off"); } catch { /* lasts for this visit */ } };

  const prepare = () => { setCard(onFeed ? currentCard(url.post)?.actions ?? null : null); setQuery(""); };
  const show = (what: "palette" | "help") => { prepare(); setOpen(what); };
  /** Works in search fields too, but in the editor the same keys insert a link. */
  const toggle = (event: KeyboardEvent) => { if (event.target instanceof HTMLTextAreaElement) return; prepare(); setOpen((now) => (now === "palette" ? null : "palette")); };
  useEffect(() => {
    const listen = (e: Event) => show((e as CustomEvent<"palette" | "help">).detail);
    window.addEventListener(OPEN, listen);
    return () => window.removeEventListener(OPEN, listen);
  });

  const to = (view: "feed" | "co-edited" | "trash") => () => { if (onFeed) { window.scrollTo(0, 0); void go.view(view); } else router.push(feedHref({ view })); };
  const newPost = () => { if (!viewer) loadPage(loginHref(feedHref({ mode: "new" }))); else if (onFeed) { window.scrollTo(0, 0); void go.create(); } else router.push(feedHref({ mode: "new" })); };
  const search = () => { if (onFeed) { const box = document.getElementById("search") as HTMLInputElement | null; box?.focus(); box?.select(); } else router.push("/"); };
  const profile = () => router.push(viewer ? `/@${viewer.username}` : "/login");

  const commands: Command[] = [
    { id: "feed", group: "Go to", label: "Feed", keys: ["G", "F"], run: to("feed") },
    { id: "co-edited", group: "Go to", label: "Co-edited", keys: ["G", "C"], run: to("co-edited") },
    { id: "trash", group: "Go to", label: "Trash", keys: ["G", "T"], run: to("trash") },
    ...(viewer ? [{ id: "profile", group: "Go to" as const, label: "Your profile", keys: ["G", "P"] as RegisterableHotkey, run: profile }] : []),
    { id: "about", group: "Go to", label: "About", run: () => router.push("/about") },
    { id: "new", group: "Do", label: "New post", keys: "N", run: newPost },
    { id: "search", group: "Do", label: "Search posts", keys: "/", run: search },
    { id: "help", group: "Do", label: "Keyboard shortcuts", keys: "?", run: () => show("help") },
    { id: "keys", group: "Do", label: suspended ? "Turn single-key shortcuts on" : "Turn single-key shortcuts off", run: toggleSingleKeys },
    { id: "theme", group: "Do", label: "Switch theme", also: "dark light mode system", hint: `now ${theme.label.toLowerCase()}`, run: theme.switchTheme },
    viewer
      ? { id: "logout", group: "Do", label: "Log out", run: () => { void signOut().then((failure) => { if (!failure) loadPage("/"); }); } }
      : { id: "login", group: "Do", label: "Log in", run: () => loadPage("/login") },
  ];
  const forCard = (c: CardActions): Command[] => ([
    ["edit", c.edit, "Edit", "E"], ["history", c.history, "History", "H"], ["comments", c.comments, "Comments", "C"], ["change", c.change, "Last change", "D"], ["react", c.react, "React", "R"],
    ["toggle", c.toggle, "Show more or less", "O"], ["copy", c.copy, "Copy link", null], ["restore", c.restore, "Restore from Trash", null], ["delete", c.trash, "Move to Trash…", null],
  ] as [string, (() => void) | undefined, string, string | null][]).flatMap(([id, run, label, keys]) => (run ? [{ id, group: "This post" as const, label, run, ...(keys && { keys: keys as RegisterableHotkey }) }] : []));

  const onCard = (name: keyof CardActions) => () => { const c = currentCard(url.post)?.actions[name]; if (typeof c === "function") c(); };
  const closePanel = () => {
    if (!onFeed || !url.tab) return;
    const back = document.querySelector<HTMLElement>(`[data-post="${CSS.escape(url.post ?? "")}"]`);
    void go.closePanel();
    back?.focus({ preventScroll: true });
  };
  const free = open === null, feedOnly = { enabled: free && onFeed };
  useHotkeys([
    { hotkey: "Mod+K", callback: toggle, options: { ignoreInputs: false } },
    { hotkey: "Mod+Z", callback: () => { undoLatest(); }, options: { enabled: free, ignoreInputs: true, preventDefault: false } },
    { hotkey: "Escape", callback: closePanel, options: { ...feedOnly, ignoreInputs: true, preventDefault: false } },
    ...commands.flatMap((c) => (c.keys ? [{ hotkey: c.keys, callback: c.run, options: { enabled: free } }] : [])),
    { hotkey: "J", callback: () => moveToCard(1, url.post), options: feedOnly },
    { hotkey: "K", callback: () => moveToCard(-1, url.post), options: feedOnly },
    { hotkey: "E", callback: onCard("edit"), options: feedOnly },
    { hotkey: "H", callback: onCard("history"), options: feedOnly },
    { hotkey: "C", callback: onCard("comments"), options: feedOnly },
    { hotkey: "D", callback: onCard("change"), options: feedOnly },
    { hotkey: "R", callback: onCard("react"), options: feedOnly },
    { hotkey: "O", callback: onCard("toggle"), options: feedOnly },
  ]);

  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (c: Command) => words.every((w) => `${c.label} ${c.group} ${c.also ?? ""}`.toLowerCase().includes(w));
    const list = [...(card ? forCard(card) : []), ...commands].filter(match);
    if (!words.length || !open) return list;
    const posts = loadedCards(client).filter((p) => words.every((w) => postLabel(p).toLowerCase().includes(w))).slice(0, 6)
      .map((p): Command => ({ id: p.id, group: "Posts", label: postLabel(p), run: () => (onFeed ? void go.open(p.id) : router.push(feedHref({ post: p.id }))) }));
    return [...list, ...posts, { id: "find", group: "Posts" as const, label: `Search all posts for “${query.trim()}”`, run: () => { if (onFeed) void go.search(query.trim()); else router.push(feedHref({ q: query.trim() })); } }];
    // The list is rebuilt only when what it shows can change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, card, open, suspended, theme.label, path]);
  const groups = (["This post", "Posts", "Go to", "Do"] as const).map((name) => ({ name, items: found.filter((c) => c.group === name) })).filter((g) => g.items.length);
  const run = (command: Command) => { setOpen(null); requestAnimationFrame(command.run); };

  return (
    <>
      <Dialog open={open === "palette"} onOpenChange={(next) => setOpen(next ? "palette" : null)}>
        <DialogContent showCloseButton={false} className="top-[12vh] max-w-[34rem]! translate-y-0 gap-0 overflow-hidden p-0">
          <DialogTitle className="sr-only">Commands</DialogTitle>
          <DialogDescription className="sr-only">Type to find a command or a post, then press Enter.</DialogDescription>
          <Autocomplete.Root items={groups} filter={null} inline open autoHighlight="always" keepHighlight value={query} onValueChange={setQuery} itemToStringValue={(c: Command) => c.label}>
            <Autocomplete.Input autoFocus placeholder="Find a command or a post" aria-label="Find a command or a post" className="h-12 w-full border-b border-border bg-transparent px-4 text-base outline-none placeholder:text-subtle-foreground" />
            <Autocomplete.List className="max-h-[min(26rem,56dvh)] overflow-y-auto overscroll-contain p-1.5">
              {(group: { name: string; items: Command[] }) => (
                <Autocomplete.Group key={group.name} items={group.items}>
                  <Autocomplete.GroupLabel className="truncate px-2.5 pt-2.5 pb-1 text-meta text-muted-foreground">{group.name === "This post" && card ? card.label : group.name}</Autocomplete.GroupLabel>
                  <Autocomplete.Collection>
                    {(c: Command) => (
                      <Autocomplete.Item key={c.id} value={c} onClick={() => run(c)} className="flex min-h-9 cursor-pointer items-center justify-between gap-4 rounded-md px-2.5 py-1.5 outline-none data-highlighted:bg-surface-hover pointer-coarse:min-h-11">
                        <span className="min-w-0 truncate">{c.label}{c.hint && <span className="text-muted-foreground">, {c.hint}</span>}</span>{c.keys && !suspended && <Keys keys={c.keys} />}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.Collection>
                </Autocomplete.Group>
              )}
            </Autocomplete.List>
          </Autocomplete.Root>
        </DialogContent>
      </Dialog>

      <Dialog open={open === "help"} onOpenChange={(next) => setOpen(next ? "help" : null)}>
        <DialogContent className="max-w-[34rem]!">
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Post shortcuts work on the post you moved to, or the first one in view.</DialogDescription>
          <div className="grid gap-x-10 gap-y-1 sm:grid-cols-2">
            {HELP.map((column, i) => (
              <dl key={i} className="grid content-start gap-1">
                {column.map(([label, keys]) => <div key={label} className="flex min-h-7 items-center justify-between gap-4"><dt>{label}</dt><dd><Keys keys={keys} /></dd></div>)}
              </dl>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2.5 border-t border-border pt-4"><input type="checkbox" checked={!suspended} onChange={toggleSingleKeys} className="size-4 accent-foreground" />Use single-key shortcuts</label>
        </DialogContent>
      </Dialog>
    </>
  );
}

const HELP: [string, RegisterableHotkey][][] = [
  [["Next post", "J"], ["Previous post", "K"], ["Edit", "E"], ["History", "H"], ["Comments", "C"], ["Last change", "D"], ["React", "R"], ["Show more or less", "O"]],
  [["Commands", "Mod+K"], ["New post", "N"], ["Search", "/"], ["Feed", ["G", "F"]], ["Co-edited", ["G", "C"]], ["Trash", ["G", "T"]], ["Close panel", "Escape"], ["Undo", "Mod+Z"]],
];
