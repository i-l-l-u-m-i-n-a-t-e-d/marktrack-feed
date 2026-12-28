import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { safeReturnTo } from "@/lib/auth/return-to";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sign up" };

export default function Page({ searchParams }: PageProps<"/signup">) {
  return <Suspense><SignUp searchParams={searchParams} /></Suspense>;
}

async function SignUp({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const { next } = await searchParams;
  const target = safeReturnTo(typeof next === "string" ? next : null);
  if (await getSession()) redirect(target);
  const login = target === "/" ? "/login" : `/login?next=${encodeURIComponent(target)}`;
  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div>
        <h1 className="font-serif text-[2rem] leading-10 font-semibold">Sign up</h1>
        <p className="mt-1.5 mb-7 text-muted-foreground">You can start editing right away. No confirmation email.</p>
        <AuthForm mode="signup" next={target} />
        <p className="mt-6 text-muted-foreground">Already have an account? <Link href={login} className="text-accent-ink underline underline-offset-3">Log in</Link></p>
      </div>
      <aside className="border-t border-border pt-8 font-serif text-read text-pretty md:border-t-0 md:border-l md:pt-1 md:pl-12">
        <p>Nobody owns a post here.</p>
        <p className="mt-3 text-muted-foreground">Fix a typo, add a source, rewrite a paragraph. Your name goes on the change, and the version before it stays one click away.</p>
      </aside>
    </div>
  );
}
