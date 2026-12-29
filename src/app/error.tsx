"use client";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/workshop/Notice";

/** Usually the database waking up. Trying again is almost always enough. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Notice title="The page did not load"><p>Something went wrong on our side. Nothing you wrote is lost.</p><Button className="font-sans" onClick={reset}>Try again</Button></Notice>;
}
