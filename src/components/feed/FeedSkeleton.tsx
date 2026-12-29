export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading posts" className="divide-y divide-border">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="py-10 motion-safe:animate-pulse">
          <div className="h-3 w-48 rounded-sm bg-surface-subtle" />
          <div className="mt-4 h-7 w-4/5 rounded-sm bg-surface-hover" />
          <div className="mt-6 grid gap-3">{["w-full", "w-full", "w-11/12", "w-3/5"].map((w, k) => <div key={k} className={`h-4 rounded-sm bg-surface-subtle ${w}`} />)}</div>
        </div>
      ))}
    </div>
  );
}
