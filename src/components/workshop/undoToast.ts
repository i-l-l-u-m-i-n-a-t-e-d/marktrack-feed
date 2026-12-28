import { toast } from "@/components/ui/toast";
import { offerUndo } from "@/lib/undo";

const UNDO_MS = 10_000;

export function undoToast(title: string, description: string | undefined, action: () => void) {
  const run = offerUndo(() => { toast.close(id); action(); }, UNDO_MS);
  const id = toast.add({ title, description, timeout: UNDO_MS, actionProps: { children: "Undo", onClick: run } });
}
