"use client";
import { useQuery } from "@tanstack/react-query";
import { Ago, Author, VersionMark } from "@/components/post/bits";
import { useUrl } from "@/components/workshop/useUrl";
import { api } from "@/lib/client-api";
import { keys } from "@/lib/feed-cache";
import { postLabel } from "@/lib/post-label";
import type { RecentEdit } from "@/types/post";

/** The side column when nothing is open: proof that this feed keeps being rewritten. */
export function LatestEdits({ initial }: { initial: RecentEdit[] }) {
  const { go } = useUrl();
  const { data } = useQuery({ queryKey: keys.activity, queryFn: ({ signal }) => api<RecentEdit[]>("/activity", { signal }), initialData: initial });
  if (!data.length) return null;
  return (
    <section aria-labelledby="latest-edits">
      <h2 id="latest-edits" className="font-medium">Latest edits</h2>
      <ol className="mt-3 divide-y divide-border">
        {data.map((e) => (
          <li key={e.postId} className="flex gap-3 py-3">
            <VersionMark version={e.version} className="mt-0.5 h-fit shrink-0" />
            <div className="min-w-0">
              <p className="text-meta text-muted-foreground"><Author author={e.editor} /> <Ago at={e.at} /></p>
              <button type="button" onClick={() => void go.panel(e.postId, "history")} className="line-clamp-2 min-h-6 pt-0.5 text-start underline-offset-3 hover:underline">{postLabel(e)}</button>
              {e.summary && <p className="mt-0.5 line-clamp-2 text-meta text-muted-foreground">{e.summary}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
