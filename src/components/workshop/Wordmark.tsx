import Link from "next/link";

/** The name written over its own earlier trace, which is what a palimpsest is. */
export function Wordmark() {
  return (
    <Link href="/" aria-label="Palimpsest, home" className="relative isolate inline-block rounded-sm font-serif text-[1.375rem] leading-7 font-semibold before:absolute before:top-[0.3em] before:left-[0.3em] before:-z-1 before:text-surface-hover before:content-['Palimpsest']">Palimpsest</Link>
  );
}
