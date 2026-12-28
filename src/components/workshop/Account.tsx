"use client";
import { loadPage } from "@/lib/client-api";
import { IconDeviceDesktop, IconLogin2, IconLogout, IconMoon, IconSun, IconUser, type Icon } from "@tabler/icons-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { signOut } from "@/lib/auth/client";
import type { CurrentUser } from "@/lib/auth/types";
import { getTheme, setTheme, type Theme } from "@/lib/theme";

const THEMES: Record<Theme, { label: string; icon: Icon; next: Theme }> = {
  system: { label: "System theme", icon: IconDeviceDesktop, next: "light" },
  light: { label: "Light theme", icon: IconSun, next: "dark" },
  dark: { label: "Dark theme", icon: IconMoon, next: "system" },
};

export function useTheme() {
  const theme = useSyncExternalStore((notify) => { window.addEventListener("themechange", notify); return () => window.removeEventListener("themechange", notify); }, getTheme, () => "system" as const);
  return { ...THEMES[theme], switchTheme: () => setTheme(THEMES[theme].next) };
}

function useLogOut() {
  const [leaving, setLeaving] = useState(false);
  const logOut = async () => {
    setLeaving(true);
    const failure = await signOut();
    if (!failure) return loadPage("/");
    setLeaving(false);
    toast.add({ type: "error", title: "You are still logged in", description: failure.message });
  };
  return { leaving, logOut };
}

function ThemeButton() {
  const { label, icon: Glyph, switchTheme } = useTheme();
  return <Button variant="ghost" size="icon-sm" onClick={switchTheme} aria-label={`${label}. Switch theme.`} title={label}><Glyph stroke={1.5} aria-hidden /></Button>;
}

/** Desktop: everything in sight, so logging out never needs looking for. */
export function AccountBlock({ viewer }: { viewer: CurrentUser | null }) {
  const { leaving, logOut } = useLogOut();
  if (!viewer) return (
    <div className="grid gap-2">
      <Link href="/login" className={buttonVariants()}>Log in</Link>
      <div className="flex items-center gap-1"><Link href="/signup" className={buttonVariants({ variant: "outline", className: "flex-1" })}>Sign up</Link><ThemeButton /></div>
    </div>
  );
  return (
    <div className="grid gap-2">
      <Link href={`/@${viewer.username}`} prefetch={false} className="rounded-md px-2.5 py-1.5 hover:bg-surface-subtle">
        <span className="block truncate font-medium">{viewer.name}</span><span className="block truncate text-meta text-muted-foreground">@{viewer.username}</span>
      </Link>
      <div className="flex items-center gap-1"><Button variant="outline" size="sm" className="flex-1" onClick={logOut} disabled={leaving}>{leaving ? "Logging out…" : "Log out"}</Button><ThemeButton /></div>
    </div>
  );
}

/** Phone: the same choices behind the initials in the top bar. */
export function AccountMenu({ viewer }: { viewer: CurrentUser | null }) {
  const { leaving, logOut } = useLogOut();
  const { label, icon: Glyph, switchTheme } = useTheme();
  if (!viewer) return (
    <div className="flex items-center gap-1"><ThemeButton /><Link href="/login" className={buttonVariants({ size: "sm" })}><IconLogin2 stroke={1.5} aria-hidden />Log in</Link></div>
  );
  const initials = viewer.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Account: ${viewer.name}`} className="grid size-11 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-ring">
        <span data-initials={initials} className="grid size-8 place-items-center rounded-full border border-border-strong bg-surface-subtle text-meta font-semibold before:content-[attr(data-initials)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem render={<Link href={`/@${viewer.username}`} prefetch={false} />}><IconUser stroke={1.5} />{viewer.name}</DropdownMenuItem>
        <DropdownMenuItem closeOnClick={false} onClick={switchTheme}><Glyph stroke={1.5} />{label}</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={logOut} disabled={leaving}><IconLogout stroke={1.5} />{leaving ? "Logging out…" : "Log out"}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
