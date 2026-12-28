import { read } from "@/db";
import { readRoute } from "@/lib/api";
import { getRecentEdits } from "@/lib/posts/history";

export const GET = readRoute(() => read((db) => getRecentEdits(db)));
