// Puts the demo back to its first day: removes every account, post and comment, then seeds again
// with the same dates as before. Production also needs --confirm with the name of the project.
import { sql } from "drizzle-orm";
import { withScriptDb } from "./db";
import { report, seed } from "./seed";

const PRODUCTION_NAME = "palimpsest-prod";

await withScriptDb(async (db, target) => {
  const confirmed = process.argv[process.argv.indexOf("--confirm") + 1] === PRODUCTION_NAME;
  if (target === "production" && !confirmed) throw new Error(`This deletes everything people wrote. To go ahead, add: --confirm ${PRODUCTION_NAME}`);
  await db.transaction(async (tx) => {
    await tx.execute(sql`truncate reactions, comments, post_events, post_revisions, posts, session, account, verification, rate_limit, "user"`);
    await seed(tx as unknown as typeof db); // one transaction: visitors never see an empty feed
  });
  console.log(`Restored ${target}:`, await report(db));
});
