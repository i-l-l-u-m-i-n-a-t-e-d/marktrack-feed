import { getDb } from "@/db";
import { createAuth, type Auth } from "./factory";

let instance: Auth | undefined;

/** Created on first use, so a build works without a database address. */
export function getAuth(): Auth {
  return (instance ??= createAuth(getDb(), { transaction: false }));
}
