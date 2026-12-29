import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NobodyHere() {
  return (
    <div className="pt-6">
      <h1 className="font-serif text-[2rem] leading-10 font-semibold">Nobody signs with this name</h1>
      <p className="mt-3 mb-6 font-serif text-read text-muted-foreground">Check the spelling, or find the person through one of their posts.</p>
      <Link href="/" className={buttonVariants()}>Go to the feed</Link>
    </div>
  );
}
