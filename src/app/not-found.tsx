import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/workshop/Notice";

export const metadata: Metadata = { title: "Not found" };

export default function NotFound() {
  return <Notice title="This page was never written"><p>The address may have a typo, or the person may not have an account here.</p><Link href="/" className={buttonVariants({ className: "font-sans" })}>Go to the feed</Link></Notice>;
}
