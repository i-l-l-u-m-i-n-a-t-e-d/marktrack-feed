"use client";
import { Button } from "@/components/ui/button";

export function PanelError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="py-6">
      <p>{error.message}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={retry}>Try again</Button>
    </div>
  );
}

export function PanelLoading({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-5 py-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid gap-2 motion-safe:animate-pulse"><div className="h-3 w-2/5 rounded-sm bg-surface-hover" /><div className="h-3 w-full rounded-sm bg-surface-subtle" /><div className="h-3 w-4/5 rounded-sm bg-surface-subtle" /></div>
      ))}
    </div>
  );
}
