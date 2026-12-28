"use client";
import { IconCommand } from "@tabler/icons-react";
import { Keys, openCommands } from "./Commands";

export function CommandButton() {
  return (
    <button type="button" onClick={() => openCommands()} className="flex h-9 items-center gap-2.5 rounded-md px-2.5 text-muted-foreground transition-colors hover:bg-surface-subtle hover:text-foreground">
      <IconCommand size={18} stroke={1.5} aria-hidden />Commands<span className="ms-auto"><Keys keys="Mod+K" /></span>
    </button>
  );
}
