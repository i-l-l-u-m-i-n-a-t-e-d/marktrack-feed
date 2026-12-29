"use client";
import { Dialog } from "@base-ui/react/dialog";
import type { ReactNode } from "react";
import { useMedia } from "@/components/workshop/useMedia";

/** On a phone the editor takes the whole screen, so the keyboard never fights with the feed for room. */
export function EditorFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const phone = useMedia("(max-width: 639px)");
  if (!phone) return children;
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Popup className="fixed inset-0 z-50 h-dvh overflow-y-auto overscroll-contain bg-background px-4 pt-3 outline-none">
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
