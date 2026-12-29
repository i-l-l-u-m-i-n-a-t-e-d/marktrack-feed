import { z } from "zod";
import { quickChange, readBody, writeRoute } from "@/lib/api";
import { REACTION_KINDS } from "@/lib/reactions/catalog";
import { removeReaction, setReaction } from "@/lib/reactions/service";
import { versionNumber } from "@/lib/posts/input";

type Params = { id: string; kind: string };
const kindOf = (params: Params) => z.enum(REACTION_KINDS).parse(params.kind);

export const PUT = writeRoute<Params>(async (user, request, params) => {
  const { version } = await readBody(request, z.strictObject({ version: versionNumber }));
  return quickChange(user, "reaction", (db) => setReaction(db, { postId: params.id, userId: user.id, kind: kindOf(params), version }));
});

export const DELETE = writeRoute<Params>((user, _request, params) =>
  quickChange(user, "reaction", (db) => removeReaction(db, { postId: params.id, userId: user.id, kind: kindOf(params) })));
