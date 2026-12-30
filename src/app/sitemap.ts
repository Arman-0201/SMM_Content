import { and, eq, inArray, isNotNull } from "drizzle-orm";
import type { MetadataRoute } from "next";
import { db, schema as s } from "@/db";
import { getArticles, getCourses, getProjects, getServices } from "@/lib/content";
import { siteUrl } from "@/lib/env";
import { LOCALES } from "@/lib/types";

export const dynamic = "force-dynamic";
/** Only what is published, per language, with hreflang alternates. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const groups = new Map<string, { url: string; locale: string; at: Date }[]>();
  const add = (key: string, locale: string, path: string, at: Date) => groups.set(key, [...(groups.get(key) ?? []), { url: `${base}/${locale}${path}`, locale, at }]);
  const pages = await db.select({ key: s.pages.key, locale: s.translations.locale, at: s.pages.updatedAt }).from(s.pages)
    .innerJoin(s.translations, and(eq(s.translations.entity, "pages"), eq(s.translations.entityId, s.pages.id), eq(s.translations.status, "published"), inArray(s.translations.locale, [...LOCALES])))
    .where(and(eq(s.pages.status, "published"), isNotNull(s.pages.publishedAt)));
  for (const p of pages) add(`p:${p.key}`, p.locale, p.key === "home" ? "" : `/${p.key}`, p.at);
  for (const l of LOCALES) {
    for (const [seg, items] of [["services", await getServices(l)], ["portfolio", await getProjects(l)], ["education", await getCourses(l)], ["blog", await getArticles(l)]] as const)
      for (const i of items) add(i.id, l, `/${seg}/${i.slug}`, i.updatedAt);
  }
  return [...groups.values()].flatMap((g) => g.map((x) => ({ url: x.url, lastModified: x.at, alternates: { languages: Object.fromEntries(g.map((y) => [y.locale, y.url])) } })));
}
