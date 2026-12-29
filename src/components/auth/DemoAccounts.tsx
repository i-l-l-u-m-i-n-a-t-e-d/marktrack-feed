"use client";
import { loadPage } from "@/lib/client-api";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth/client";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/auth/demo";
import { safeReturnTo } from "@/lib/auth/return-to";

export function DemoAccounts({ next }: { next: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enter = async (email: string) => {
    setBusy(email);
    setError(null);
    const failure = await signIn({ email, password: DEMO_PASSWORD });
    if (!failure) return loadPage(safeReturnTo(next));
    setBusy(null);
    setError(failure.message);
  };
  return (
    <section aria-labelledby="demo" className="border-t border-border pt-8 md:border-t-0 md:border-l md:pt-0 md:pl-12">
      <h2 id="demo" className="font-serif text-[1.25rem] leading-7 font-semibold">Just looking around?</h2>
      <p className="mt-1.5 text-pretty text-muted-foreground">Use a demo account. Each one already has posts, edits and comments.</p>
      <ul className="mt-5 grid gap-5">
        {DEMO_ACCOUNTS.map(({ name, email, about }) => (
          <li key={email}>
            <Button variant="outline" className="w-full" disabled={busy !== null} onClick={() => void enter(email)}>{busy === email ? "Logging in…" : `Continue as ${name}`}</Button>
            <p className="mt-1.5 text-meta text-muted-foreground">{about} <span className="block font-mono">{email}</span></p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-meta text-muted-foreground">Password for both: <span className="font-mono text-foreground">{DEMO_PASSWORD}</span></p>
      {error && <p role="alert" className="mt-3 text-destructive">{error}</p>}
    </section>
  );
}
