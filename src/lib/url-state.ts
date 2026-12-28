// Everything that can be linked to lives in the address: the view, the open post, the panel and what it compares.
import { createLoader, createSerializer, type inferParserType, parseAsInteger, parseAsString, parseAsStringLiteral } from "nuqs/server";
import { FEED_VIEWS } from "@/types/feed";

export const urlState = {
  view: parseAsStringLiteral(FEED_VIEWS).withDefault("feed"),
  q: parseAsString.withDefault(""),
  post: parseAsString,
  tab: parseAsStringLiteral(["history", "comments"]),
  /** The two versions being compared in History. */
  from: parseAsInteger,
  to: parseAsInteger,
  /** An open editor. It survives a trip to the login page. */
  mode: parseAsStringLiteral(["edit", "new"]),
};

export const loadUrlState = createLoader(urlState);
const serialize = createSerializer(urlState);
type Values = inferParserType<typeof urlState>;
export type UrlState = { [K in keyof Values]?: Values[K] | null };
export const feedHref = (state: UrlState) => serialize("/", state);
