import { Suspense } from "react";
import { AccountBlock, AccountMenu } from "@/components/workshop/Account";
import { Commands } from "@/components/workshop/Commands";
import { CommandButton } from "@/components/workshop/CommandButton";
import { NavLinks, NavList } from "@/components/workshop/NavLinks";
import { Wordmark } from "@/components/workshop/Wordmark";
import { getSession } from "@/lib/auth/session";

/** The frame is static. Only the account corner waits for the session. */
export default function WorkshopLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto max-w-[44rem] px-4 sm:px-6 lg:grid lg:max-w-[90rem] lg:grid-cols-[12.5rem_minmax(0,41rem)] lg:justify-center lg:gap-x-10 xl:grid-cols-[12.5rem_minmax(0,41rem)_minmax(20rem,var(--inspector))] xl:gap-x-12">
      <header className="sticky top-0 z-30 -mx-4 border-b border-border bg-background px-4 sm:-mx-6 sm:px-6 lg:hidden">
        <div className="flex h-14 items-center justify-between"><Wordmark /><Suspense fallback={<span className="size-11" />}><TopAccount /></Suspense></div>
        <nav aria-label="Main"><Suspense fallback={<NavList layout="row" />}><NavLinks layout="row" /></Suspense></nav>
      </header>
      <header className="sticky top-0 hidden h-dvh flex-col gap-8 pt-10 pb-6 lg:flex">
        <div className="px-2.5"><Wordmark /></div>
        <nav aria-label="Main"><Suspense fallback={<NavList layout="side" />}><NavLinks layout="side" /></Suspense></nav>
        <div className="mt-auto grid gap-4"><CommandButton /><Suspense><SideAccount /></Suspense></div>
      </header>
      {children}
      <Suspense><CommandLayer /></Suspense>
    </div>
  );
}

async function SideAccount() { return <AccountBlock viewer={await getSession()} />; }
async function TopAccount() { return <AccountMenu viewer={await getSession()} />; }
async function CommandLayer() { return <Commands viewer={await getSession()} />; }
