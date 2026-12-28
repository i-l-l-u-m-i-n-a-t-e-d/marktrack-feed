"use client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { useSignedIn } from "@/components/workshop/viewer";
import { api } from "@/lib/client-api";
import { findCard, keys, patchCard } from "@/lib/feed-cache";
import type { ReactionKind } from "@/lib/reactions/catalog";
import { withMine } from "@/lib/reactions/state";
import type { PostCard } from "@/types/feed";

/** What the person wants, and what the server last confirmed. One request at a time per button, always for the latest wish. */
const wishes = new Map<string, { wanted: number | null; saved: number | null; busy: boolean }>();

export function useReactions(post: PostCard) {
  const client = useQueryClient();
  const signedIn = useSignedIn();

  const show = (kind: ReactionKind, version: number | null) =>
    patchCard(client, post.id, (card) => ({ ...card, reactions: withMine(card.reactions, kind, version, card.version) }));

  return (kind: ReactionKind) => signedIn(() => {
    const key = `${post.id}:${kind}`;
    const mine = (findCard(client, post.id) ?? post).reactions.find((r) => r.kind === kind)!.mine;
    // A reaction to an earlier version moves to this one. A reaction to this version is taken back.
    const wanted = mine === post.version ? null : post.version;
    const wish = wishes.get(key) ?? { wanted, saved: mine, busy: false };
    wish.wanted = wanted;
    wishes.set(key, wish);
    show(kind, wanted);
    if (!wish.busy) void send(key, wish);

    async function send(name: string, w: typeof wish) {
      w.busy = true;
      try {
        while (w.wanted !== w.saved) {
          const target = w.wanted;
          await api(`/posts/${post.id}/reactions/${kind}`, target === null ? { method: "DELETE" } : { method: "PUT", body: { version: target } });
          w.saved = target;
        }
        void client.invalidateQueries({ queryKey: keys.reactors(post.id) });
      } catch (error) {
        show(kind, w.saved);
        toast.add({ type: "error", title: "Your reaction was not saved", description: (error as Error).message });
      } finally {
        wishes.delete(name);
      }
    }
  }, { post: post.id });
}
