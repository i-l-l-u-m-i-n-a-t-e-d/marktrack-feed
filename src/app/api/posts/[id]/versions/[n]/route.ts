import { read } from "@/db";
import { readRoute } from "@/lib/api";
import { DomainError } from "@/lib/errors";
import { getVersion } from "@/lib/posts/history";

export const GET = readRoute<{ id: string; n: string }>((_request, { id, n }) => {
  if (!/^[1-9]\d{0,5}$/.test(n)) throw new DomainError(422, "VERSION_NOT_FOUND");
  return read((db) => getVersion(db, id, Number(n)));
});
