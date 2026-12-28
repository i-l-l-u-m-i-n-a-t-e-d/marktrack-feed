import { Suspense } from "react";
import { AuthForm } from "@/components/auth/AuthForm";
import { safeReturnTo } from "@/lib/auth/return-to";

export default function Page({ searchParams }: PageProps<"/signup">) {
  return <main><h1>Sign up</h1><Suspense><Form searchParams={searchParams} /></Suspense></main>;
}

async function Form({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const { next } = await searchParams;
  return <AuthForm mode="signup" next={safeReturnTo(typeof next === "string" ? next : null)} />;
}
