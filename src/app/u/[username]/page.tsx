import { eq } from "drizzle-orm";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { read } from "@/db";
import { user } from "@/db/schema";

export default function Page({ params }: PageProps<"/u/[username]">) {
  return <main><Suspense fallback={<p>Loading…</p>}><Profile params={params} /></Suspense></main>;
}

async function Profile({ params }: Pick<PageProps<"/u/[username]">, "params">) {
  const { username } = await params;
  if (username !== username.toLowerCase()) permanentRedirect(`/@${username.toLowerCase()}`);
  const [person] = await read((db) => db.select({ name: user.name, username: user.username, bio: user.bio }).from(user).where(eq(user.username, username)));
  if (!person) notFound();
  return <><h1>{person.name}</h1><p>@{person.username}</p><p>{person.bio}</p></>;
}
