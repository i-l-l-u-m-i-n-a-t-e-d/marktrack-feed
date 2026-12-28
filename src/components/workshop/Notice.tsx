import type { ReactNode } from "react";
import { Wordmark } from "./Wordmark";

/** A whole page with one message: not found, or something broke. */
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[41rem] px-5">
      <header className="flex h-20 items-center"><Wordmark /></header>
      <main id="content" tabIndex={-1} className="pt-16 pb-20 outline-none">
        <h1 className="font-serif text-[2rem] leading-10 font-semibold text-balance">{title}</h1>
        <div className="mt-3 grid justify-items-start gap-6 font-serif text-read text-muted-foreground">{children}</div>
      </main>
    </div>
  );
}
