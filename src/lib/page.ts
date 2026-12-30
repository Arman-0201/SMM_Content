import { getSettings } from "./settings";
import "server-only";
import type { Metadata } from "next";
import { and, eq } from "drizzle-orm";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { getAlternates, resolveSlug, str } from "./content";
import { isLocale, type Locale } from "./types";

export type P<T extends string = never> = { params: Promise<Record<"locale" | T, string>>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function localeOf(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params;
  if (!isLocale(locale)) { await followRedirect(`/${locale}`); notFound(); }
  return locale;
}
export async function followRedirect(path: string) {
  const [r] = await db.select().from(s.redirects).where(and(eq(s.redirects.fromPath, path), eq(s.redirects.status, "published")));
  if (r) { if (r.permanent) permanentRedirect(r.toPath); redirect(r.toPath); }
}

/** Finds by localised slug. A slug from another language redirects to its translation, or to the list if there is none. */
export async function bySlug<T extends { slug: string | null }>(items: T[], entity: string, base: string, slug: string, locale: Locale): Promise<T> {
  const wanted = decodeURIComponent(slug);
  const hit = items.find((i) => i.slug === wanted);
  if (hit) return hit;
  const other = await resolveSlug(entity, wanted, locale);
  if (other && items.some((i) => i.slug === other)) redirect(`/${locale}/${base}/${other}`);
  if (other === null) redirect(`/${locale}/${base}`);
  await followRedirect(`/${locale}/${base}/${wanted}`);
  notFound();
}

export async function docMeta(entity: string, base: string, d: { id: string; t: Record<string, unknown>; coverId?: string | null }, locale: Locale): Promise<Metadata> {
  const alt = await getAlternates(entity, d.id);
  const url = (l: string) => `/${l}/${base}/${alt[l as Locale]}`;
  const title = str(d.t.seoTitle) || str(d.t.title);
  const description = str(d.t.seoDescription) || str(d.t.summary) || str(d.t.excerpt);
  const s = await getSettings();
  const image = d.coverId || s.seo.ogImageId, about = description ? { description } : {};
  return { title, ...about, alternates: { canonical: url(locale), languages: Object.fromEntries(Object.keys(alt).map((l) => [l, url(l)])) }, openGraph: { title, ...about, url: url(locale), siteName: s.seo.title[locale] || "Gohar Abroyan", type: "website", locale, ...(image ? { images: [`/media/${image}`] } : {}) } };
}
