import { read } from "@/db";
import { readRoute } from "@/lib/api";
import { getReactors } from "@/lib/reactions/service";

export const GET = readRoute<{ id: string }>((_request, { id }) => read((db) => getReactors(db, id)));
