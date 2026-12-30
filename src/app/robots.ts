import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export default async function robots(): Promise<MetadataRoute.Robots> {
  const { seo } = await getSettings();
  return { rules: seo.indexing ? { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/*/portal", "/*/request/"] } : { userAgent: "*", disallow: "/" }, sitemap: `${siteUrl()}/sitemap.xml` };
}
