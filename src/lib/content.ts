import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { db, schema as s } from "@/db";
import { cached } from "./cache";
import type { Locale, PageSection } from "./types";

const tr = s.translations;
export type Doc<T> = T & { slug: string | null; t: Record<string, unknown> };
type Base = { id: string; status: string; sortOrder: number; createdAt: Date };

/** Published entity + published translation. An untranslated item is absent in that language, never shown in another one. */
async function load(table: PgTable, entity: string, locale: string): Promise<Doc<Base>[]> {
  const c = table as unknown as typeof s.services;
  const rows = await db.select({ row: c, slug: tr.slug, t: tr.data }).from(c)
    .innerJoin(tr, and(eq(tr.entity, entity), eq(tr.entityId, c.id), eq(tr.locale, locale), eq(tr.status, "published")))
    .where(eq(c.status, "published")).orderBy(asc(c.sortOrder), desc(c.createdAt));
  return rows.map((r) => ({ ...(r.row as unknown as Base), slug: r.slug, t: r.t }));
}
const reader = <T extends PgTable>(table: T, entity: string) =>
  cached(`c:${entity}`, (locale: string) => load(table, entity, locale)) as unknown as (locale: string) => Promise<Doc<T["$inferSelect"]>[]>;

export const getServices = reader(s.services, "services");
export const getServiceCategories = reader(s.serviceCategories, "serviceCategories");
export const getPackages = reader(s.packages, "packages");
export const getProjects = reader(s.projects, "projects");
export const getProjectCategories = reader(s.projectCategories, "projectCategories");
export const getExperiences = reader(s.experiences, "experiences");
export const getAchievements = reader(s.achievements, "achievements");
export const getStatistics = reader(s.statistics, "statistics");
export const getTestimonials = reader(s.testimonials, "testimonials");
export const getFaqs = reader(s.faqs, "faqs");
export const getFaqCategories = reader(s.faqCategories, "faqCategories");
export const getArticleCategories = reader(s.articleCategories, "articleCategories");
export const getTags = reader(s.tags, "tags");
export const getNav = reader(s.navItems, "navItems");
export const getCourses = reader(s.courses, "courses");
export const getModules = reader(s.courseModules, "courseModules");
export const getLessons = reader(s.lessons, "lessons");
export const getMaterials = reader(s.materials, "materials");
export const getAnnouncements = reader(s.announcements, "announcements");
const allArticles = reader(s.articles, "articles");
export const getArticles = async (locale: string) => {
  const now = Date.now();
  const at = (a: { publishAt: Date | null; createdAt: Date }) => (a.publishAt ?? a.createdAt).getTime();
  return (await allArticles(locale)).filter((a) => at(a) <= now).sort((a, b) => at(b) - at(a));
};

export const getArticleTagMap = cached("article-tags", async () => {
  const map: Record<string, string[]> = {};
  for (const r of await db.select().from(s.articleTags)) (map[r.articleId] ??= []).push(r.tagId);
  return map;
});

export const getOpenCohorts = cached("cohorts", async () => {
  const seats = sql<number>`(select count(*)::int from ${s.bookings} b where b.cohort_id = ${s.cohorts}.id and b.status in ('approved','awaiting_payment','partially_paid','paid','confirmed','rescheduled','completed'))`;
  const rows = await db.select({ c: s.cohorts, taken: seats }).from(s.cohorts).where(eq(s.cohorts.status, "published")).orderBy(asc(s.cohorts.startsAt));
  return rows.map((r) => ({ ...r.c, seatsLeft: Math.max(0, r.c.capacity - Number(r.taken)) }));
});
export const cohortOpen = (c: { enrollmentDeadline: Date | null; startsAt: Date | null; seatsLeft: number }) => {
  const now = Date.now();
  return c.seatsLeft > 0 && !(c.enrollmentDeadline && c.enrollmentDeadline.getTime() < now) && !(c.startsAt && !c.enrollmentDeadline && c.startsAt.getTime() < now);
};

export type LivePage = { id: string; key: string; sections: PageSection[]; title: string; seoTitle: string; seoDescription: string };
export const getPage = cached("page", async (key: string, locale: string): Promise<LivePage | null> => {
  const [r] = await db.select({ p: s.pages, d: tr.data }).from(s.pages)
    .innerJoin(tr, and(eq(tr.entity, "pages"), eq(tr.entityId, s.pages.id), eq(tr.locale, locale), eq(tr.status, "published")))
    .where(and(eq(s.pages.key, key), eq(s.pages.status, "published")));
  if (!r) return null;
  const d = r.d as Record<string, string>;
  return { id: r.p.id, key, sections: r.p.live, title: d.title ?? "", seoTitle: d.seoTitle ?? "", seoDescription: d.seoDescription ?? "" };
});

/** Published languages of one item, for hreflang and for language switching on localised slugs. */
export const getAlternates = cached("alternates", async (entity: string, id: string) =>
  Object.fromEntries((await db.select({ l: tr.locale, slug: tr.slug }).from(tr).where(and(eq(tr.entity, entity), eq(tr.entityId, id), eq(tr.status, "published")))).map((r) => [r.l, r.slug])) as Partial<Record<Locale, string | null>>);

/** A slug from another language → this language's slug (or null when untranslated). */
export async function resolveSlug(entity: string, slug: string, locale: Locale) {
  const [r] = await db.select({ id: tr.entityId }).from(tr).where(and(eq(tr.entity, entity), eq(tr.slug, slug), eq(tr.status, "published"))).limit(1);
  return r ? ((await getAlternates(entity, r.id))[locale] ?? null) : undefined;
}

export type MediaInfo = { id: string; mime: string; alt: Record<string, string>; filename: string };
/** Public media only: a private file referenced by mistake renders as nothing. */
export const getMedia = cached("media", async (ids: string): Promise<Record<string, MediaInfo>> => {
  const list = ids.split(",").filter(Boolean);
  if (!list.length) return {};
  const rows = await db.select().from(s.media).where(and(inArray(s.media.id, list), eq(s.media.visibility, "public")));
  return Object.fromEntries(rows.map((m) => [m.id, { id: m.id, mime: m.mime, alt: m.alt, filename: m.filename }]));
});
export const mediaMap = (ids: (string | null | undefined)[]) => getMedia([...new Set(ids.filter((x): x is string => Boolean(x) && /^[0-9a-f-]{36}$/.test(x!)))].sort().join(","));

export const getForm = cached("form", async (idOrKey: string) => {
  const where = /^[0-9a-f-]{36}$/.test(idOrKey) ? eq(s.forms.id, idOrKey) : eq(s.forms.key, idOrKey);
  const [r] = await db.select().from(s.forms).where(and(where, eq(s.forms.status, "published")));
  return r ?? null;
});
export const DEFAULT_FORM: Record<string, string> = { smm_service: "smm_service", reel: "reel", consultation: "consultation", partnership_consultation: "consultation", individual_lesson: "enrollment", group_course: "enrollment", mentorship: "enrollment", workshop: "enrollment" };

export const str = (v: unknown) => (typeof v === "string" ? v : "");
export const lines = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : str(v).split("\n").map((x) => x.trim()).filter(Boolean));