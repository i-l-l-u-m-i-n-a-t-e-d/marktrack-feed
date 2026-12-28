"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NOTE_MAX } from "@/lib/limits";
import { postLabel } from "@/lib/post-label";
import type { PostCard } from "@/types/feed";

export function TrashDialog({ post, open, onOpenChange, onConfirm, pending }: { post: PostCard; open: boolean; onOpenChange: (open: boolean) => void; onConfirm: (reason: string) => void; pending: boolean }) {
  const [reason, setReason] = useState("");
  const id = useId();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false}>
        <form onSubmit={(e) => { e.preventDefault(); onConfirm(reason); }} className="contents">
          <DialogHeader>
            <DialogTitle>Move to Trash?</DialogTitle>
            <DialogDescription>“{postLabel(post)}” leaves the feed. Its history and comments stay, and anyone can restore it.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <label htmlFor={id} className="font-medium">Reason <span className="font-normal text-muted-foreground">(optional, shown in Trash)</span></label>
            <Input id={id} value={reason} maxLength={NOTE_MAX} onChange={(e) => setReason(e.target.value)} autoComplete="off" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={pending}>{pending ? "Moving…" : "Move to Trash"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
