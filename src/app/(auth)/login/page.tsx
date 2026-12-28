import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { safeReturnTo } from "@/lib/auth/return-to";

export default function Page({ searchParams }: PageProps<"/login">) {
  return <main><h1>Log in</h1><Suspense><Form searchParams={searchParams} /></Suspense></main>;
}

async function Form({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next } = await searchParams;
  return <AuthForm mode="login" next={safeReturnTo(typeof next === "string" ? next : null)} />;
}
