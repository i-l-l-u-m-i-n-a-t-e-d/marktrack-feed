import type { MetadataRoute } from "next";

/** The texts belong to their original pages, and crawlers would keep waking the database. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
