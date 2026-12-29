import type { Metadata } from "next";
import Link from "next/link";
import { feedHref } from "@/lib/url-state";

export const metadata: Metadata = { title: "About" };

const link = "text-accent-ink underline decoration-1 underline-offset-3";
const STEPS = [
  { mark: "v1", title: "Someone writes a post", text: "Plain text with a little Markdown. No images, no embeds." },
  { mark: "v2", title: "Someone else improves it", text: "Every saved change is a new version, signed with a name and, if they like, a note about what changed." },
  { mark: "v3", title: "Anyone can go back", text: "Any two versions can be compared and any version can return. Going back is a new version too, so nothing is ever erased." },
];

export default function Page() {
  return (
    <main id="content" tabIndex={-1} className="min-w-0 pt-8 pb-24 outline-none lg:pt-10">
      <h1 className="max-w-[34rem] font-serif text-[2.25rem] leading-11 font-semibold text-balance">A page that remembers what it used to say</h1>
      <div className="prose mt-6">
        <p>A palimpsest is a manuscript that was scraped clean and written over, with the older words still faintly showing. This is a feed that works the same way: there is one shared page, and everyone holds the pen.</p>
      </div>

      <ol className="mt-10 border-t border-border">
        {STEPS.map(({ mark, title, text }, i) => (
          <li key={mark} className="grid grid-cols-[3.5rem_1fr] border-b border-border py-6">
            <span className="sheets mt-1 h-fit w-fit px-1.5 font-mono text-meta leading-4.5 text-muted-foreground" data-depth={i + 1}>{mark}</span>
            <div><h2 className="font-serif text-[1.25rem] leading-7 font-semibold">{title}</h2><p className="mt-1 max-w-[32rem] font-serif text-[1.0625rem] leading-7 text-muted-foreground">{text}</p></div>
          </li>
        ))}
      </ol>

      <div className="prose mt-10">
        <h2>Good to know</h2>
        <ul>
          <li>Two people editing at once do not overwrite each other. Changes to different paragraphs are merged. When both touched the same lines, you choose.</li>
          <li>Deleted posts go to <Link href={feedHref({ view: "trash" })}>Trash</Link>, where anyone can restore them. There is no permanent delete.</li>
          <li>Comments belong to the person who wrote them. Only they can change them.</li>
          <li>A reaction stays with the version it was given to. If the text changed since, the feed says so.</li>
        </ul>
        <h2 id="sources">Where the texts come from</h2>
        <p>The demo posts, edits and comments were really written, edited and discussed by contributors to <a href="https://stackexchange.com" target="_blank" rel="noopener">Stack Exchange</a>, under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA</a>, and by <a href="https://github.com/18F" target="_blank" rel="noopener">18F</a>, released under <a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0</a>. Each post names its authors and links to the original.</p>
        <p>The nine demo accounts are fictional, and the dates were moved closer to today. The original authors are not involved in this project and do not endorse it.</p>
      </div>
      <p className="mt-10 border-t border-border pt-6 text-muted-foreground">Colors are <a className={link} href="https://stephango.com/flexoki" target="_blank" rel="noopener">Flexoki</a> by Steph Ango. Type is Source Serif, Source Sans and Source Code by Adobe.</p>
    </main>
  );
}
