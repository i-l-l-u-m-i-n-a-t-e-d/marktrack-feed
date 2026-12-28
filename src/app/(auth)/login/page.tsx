import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { DemoAccounts } from "@/components/auth/DemoAccounts";
import { safeReturnTo } from "@/lib/auth/return-to";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Log in" };

export default function Page({ searchParams }: PageProps<"/login">) {
  return <Suspense><Login searchParams={searchParams} /></Suspense>;
}

async function Login({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  const target = safeReturnTo(typeof next === "string" ? next : null);
  if (await getSession()) redirect(target);
  const signup = target === "/" ? "/signup" : `/signup?next=${encodeURIComponent(target)}`;
  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-12">
      <div>
        <h1 className="font-serif text-[2rem] leading-10 font-semibold">Log in</h1>
        <p className="mt-1.5 mb-7 text-muted-foreground">{target === "/" ? "Reading is open to everyone. Writing needs a name." : "Log in to continue. You will come back to where you were."}</p>
        <AuthForm mode="login" next={target} />
        <p className="mt-6 text-muted-foreground">New here? <Link href={signup} className="text-accent-ink underline underline-offset-3">Create an account</Link></p>
      </div>
      <DemoAccounts next={target} />
    </div>
  );
}
