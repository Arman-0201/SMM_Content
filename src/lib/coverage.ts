import "server-only";
import { ne } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { RESOURCES } from "./resources";
import { LOCALES } from "./types";

export type Row = { entity: string; label: string; id: string; href: string; title: string; status: string; langs: Record<string, string>; seo: string[] };

/** Translation and SEO state of everything that has text. */
export async function coverage(): Promise<Row[]> {
  const trs = await db.select().from(s.translations);
  const by = new Map<string, typeof trs>();
  for (const t of trs) by.set(`${t.entity}:${t.entityId}`, [...(by.get(`${t.entity}:${t.entityId}`) ?? []), t]);
  const out: Row[] = [];
  const push = (entity: string, label: string, id: string, href: string, status: string, hasSeo: boolean, fallback: string) => {
    const mine = by.get(`${entity}:${id}`) ?? [];
    out.push({ entity, label, id, href, status, title: String(LOCALES.map((l) => mine.find((m) => m.locale === l)?.data.title).find(Boolean) ?? fallback), langs: Object.fromEntries(LOCALES.map((l) => [l, mine.find((m) => m.locale === l)?.status ?? "missing"])), seo: hasSeo ? LOCALES.filter((l) => { const d = mine.find((m) => m.locale === l)?.data; return d && !d.seoDescription; }) : [] });
  };
  for (const p of await db.select().from(s.pages)) push("pages", "Pages", p.id, `/admin/pages/${p.id}`, p.status, true, p.key);
  const skip = new Set(["allCourses", "partnership", "reelServices", "workshops", "mentorships", "individualLessons"]);
  for (const r of Object.values(RESOURCES)) {
    if (skip.has(r.key) || !r.fields.some((f) => f.t)) continue;
    const t = r.table as unknown as typeof s.services;
    for (const d of await db.select().from(t).where(ne(t.status, "archived"))) {
      const kind = (d as unknown as { kind?: string }).kind;
      const key = r.key === "courses" ? ({ workshop: "workshops", mentorship: "mentorships", individual_lesson: "individualLessons" }[kind ?? ""] ?? "courses") : r.key;
      push(r.entity, RESOURCES[key].label, d.id, `/admin/c/${key}/${d.id}`, d.status, r.fields.some((f) => f.name === "seoTitle"), String((d as unknown as Record<string, unknown>)[r.title] ?? "—"));
    }
  }
  return out;
}
