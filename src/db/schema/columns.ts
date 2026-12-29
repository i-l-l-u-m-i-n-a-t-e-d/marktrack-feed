import { timestamp } from "drizzle-orm/pg-core";

/**
 * Every timestamp keeps milliseconds only. Postgres defaults to microseconds, which a
 * JavaScript Date cannot hold, so a feed cursor built from a Date would skip rows.
 */
export const ts = (name: string) => timestamp(name, { withTimezone: true, precision: 3 });
