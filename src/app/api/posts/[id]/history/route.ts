import { read } from "@/db";
import { readRoute } from "@/lib/api";
import { getHistory } from "@/lib/posts/history";

export const GET = readRoute<{ id: string }>((_request, { id }) => read((db) => getHistory(db, id)));
