import "server-only";
import { and, count, desc, asc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { db, schema as s, type Tx } from "@/db";
import { cleanHtml, safeUrl } from "./sanitize";
import { slugify } from "./slug";
import { fromLocalInput, TZ } from "./time";
import { FIELD_TYPES, LOCALES, type FormField, type Locale } from "./types";
import { RESOURCES, type Field, type Resource } from "./resources";

export class InputError extends Error {}
const tr = s.translations;
const T = (r: Resource) => r.table as unknown as typeof s.services;
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

export type TrInput = Partial<Record<Locale, { status: string; slug?: string; data: Record<string, unknown> }>>;
export type DocInput = { id: string | null; status: string; values: Record<string, unknown>; tr: TrInput };

export function cleanFormFields(input: unknown): FormField[] {
  if (!Array.isArray(input)) throw new InputError("Fields are invalid");
  const loc = (v: unknown) => Object.fromEntries(LOCALES.map((l) => [l, String((v as Record<string, unknown>)?.[l] ?? "").trim().slice(0, 300)]));
  const seen = new Set<string>();
  return input.map((raw: Record<string, unknown>) => {
    const key = String(raw.key ?? "").trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key) || seen.has(key)) throw new InputError(`Field key "${key}" is invalid or repeated`);
    seen.add(key);
    if (!(FIELD_TYPES as readonly unknown[]).includes(raw.type)) throw new InputError(`Field "${key}" has an unknown type`);
    const options = Array.isArray(raw.options) ? raw.options.map((o: Record<string, unknown>) => ({ value: String(o.value ?? "").trim().slice(0, 80), label: loc(o.label) })).filter((o) => o.value) : undefined;
    if ((raw.type === "select" || raw.type === "multiselect") && !options?.length) throw new InputError(`Field "${key}" needs options`);
    const show = raw.showIf as { field?: string; in?: unknown[] } | undefined;
    return {
      key, type: raw.type as FormField["type"], label: loc(raw.label), help: loc(raw.help), required: Boolean(raw.required), enabled: raw.enabled !== false, options,
      ...(show?.field ? { showIf: { field: String(show.field), in: (show.in ?? []).map(String) } } : {}),
    };
  });
}

/** Turns untrusted form values into a column value. */
function parse(f: Field, v: unknown): unknown {
  const empty = v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);
  if (f.type === "bool") return Boolean(v);
  if (f.type === "gallery" || f.type === "tags") {
    const a = Array.isArray(v) ? v : [];
    if (!a.every(isUuid)) throw new InputError(`${f.label}: invalid`);
    return a;
  }
  if (f.type === "formFields") return cleanFormFields(v ?? []);
  if (empty) {
    if (f.required) throw new InputError(`${f.label}: required`);
    return f.t ? "" : null;
  }
  const text = String(v).trim();
  switch (f.type) {
    case "number": { const n = Number(text); if (!Number.isFinite(n) || n < 0) throw new InputError(`${f.label}: must be a number`); return n; }
    case "select": if (!f.options!.includes(text)) throw new InputError(`${f.label}: invalid`); return f.name === "weekday" ? Number(text) : text;
    case "date": case "datetime": {
      const d = f.type === "date" ? new Date(`${text.slice(0, 10)}T00:00:00Z`) : fromLocalInput(text, TZ);
      if (Number.isNaN(d.getTime())) throw new InputError(`${f.label}: invalid date`);
      return d;
    }
    case "media": case "relation": if (!isUuid(text)) throw new InputError(`${f.label}: invalid`); return text;
    case "rich": return cleanHtml(text);
    case "url": if (!/^https?:\/\//i.test(text)) throw new InputError(`${f.label}: must start with https://`); return text;
    default: if (text.length > (f.max ?? 20000)) throw new InputError(`${f.label}: too long (max ${f.max})`); return text;
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function checkRules(r: Resource, v: Record<string, unknown>) {
  if ((v.priceMode === "fixed" || v.priceMode === "from") && !v.price) throw new InputError("Price: required for this pricing model");
  if (v.deposit && v.price && Number(v.deposit) > Number(v.price)) throw new InputError("Deposit: cannot exceed the price");
  if (v.rating && (Number(v.rating) > 5 || Number(v.rating) < 1)) throw new InputError("Rating: 1–5");
  if (Number(v.minAttendance) > 100) throw new InputError("Minimum attendance: 0–100");
  if (v.startsAt && v.endsAt && (v.startsAt as Date) >= (v.endsAt as Date)) throw new InputError("Ends: must be after the start");
  if (r.key === "availabilityRules" || r.key === "availabilityExceptions") {
    if (r.key === "availabilityExceptions" && !/^\d{4}-\d\d-\d\d$/.test(String(v.date))) throw new InputError("Date: YYYY-MM-DD");
    if (!v.closed && !(TIME.test(String(v.startTime)) && TIME.test(String(v.endTime)) && String(v.startTime) < String(v.endTime))) throw new InputError("Hours: use HH:MM, start before end");
  }
  if (r.key === "navItems" && !safeUrl(String(v.href))) throw new InputError("Path: must start with / or https://");
  if (r.key === "redirects" && (!/^\/[^/]/.test(String(v.fromPath)) || !safeUrl(String(v.toPath)) || v.fromPath === v.toPath)) throw new InputError("Redirect paths are invalid");
}

async function uniqueSlug(tx: Tx, entity: string, locale: string, wanted: string, id: string) {
  const base = slugify(wanted) || "item";
  const taken = new Set((await tx.select({ slug: tr.slug, id: tr.entityId }).from(tr).where(and(eq(tr.entity, entity), eq(tr.locale, locale), ilike(tr.slug, `${base}%`)))).filter((x) => x.id !== id).map((x) => x.slug));
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

export async function saveTranslations(tx: Tx, entity: string, id: string, fields: Field[], input: TrInput, slugFrom?: string) {
  for (const locale of LOCALES) {
    const x = input[locale];
    if (!x) continue;
    const status = ["draft", "review", "published"].includes(x.status) ? x.status : "draft";
    const data: Record<string, unknown> = {};
    for (const f of fields.filter((y) => y.t)) {
      try { data[f.name] = parse(status === "published" ? f : { ...f, required: false }, x.data[f.name]); }
      catch (e) { throw new InputError(`[${locale.toUpperCase()}] ${(e as Error).message}`); }
    }
    if (!Object.values(data).some(Boolean)) { // an empty language is "missing", not a draft
      await tx.delete(tr).where(and(eq(tr.entity, entity), eq(tr.entityId, id), eq(tr.locale, locale)));
      continue;
    }
    const slug = slugFrom && data[slugFrom] ? await uniqueSlug(tx, entity, locale, x.slug || String(data[slugFrom]), id) : null;
    await tx.insert(tr).values({ entity, entityId: id, locale, status, slug, data }).onConflictDoUpdate({ target: [tr.entity, tr.entityId, tr.locale], set: { status, slug, data, updatedAt: new Date() } });
  }
}

export async function saveDoc(r: Resource, input: DocInput): Promise<string> {
  const values: Record<string, unknown> = { ...r.fixed, status: ["draft", "published", "archived"].includes(input.status) ? input.status : "draft" };
  let tagIds: string[] | null = null;
  for (const f of r.fields.filter((x) => !x.t)) {
    const v = parse(f, input.values[f.name]);
    if (f.type === "tags") tagIds = v as string[];
    else if (v !== null || !NOT_NULL_DEFAULT.has(f.name)) values[f.name] = v;
  }
  checkRules(r, values);
  if (r.key === "projects" && values.resultsVerified !== true) values.resultsVerified = false;
  return db.transaction(async (tx) => {
    const table = T(r);
    let id = input.id;
    if (id) {
      const done = await tx.update(table).set(values as never).where(eq(table.id, id)).returning({ id: table.id });
      if (!done.length) throw new InputError("Item no longer exists");
    } else {
      if (r.noCreate) throw new InputError("Items of this type cannot be added");
      const [{ m }] = await tx.select({ m: sql<number>`coalesce(max(${table.sortOrder}), 0)::int` }).from(table);
      const [row] = await tx.insert(table).values({ ...values, sortOrder: m + 1 } as never).returning({ id: table.id });
      id = row.id;
    }
    await saveTranslations(tx, r.entity, id, r.fields, input.tr, r.slug ? r.title : undefined);
    if (tagIds) {
      await tx.delete(s.articleTags).where(eq(s.articleTags.articleId, id));
      if (tagIds.length) await tx.insert(s.articleTags).values(tagIds.map((tagId) => ({ articleId: id!, tagId })));
    }
    if (r.key === "materials" && values.mediaId) await tx.update(s.media).set({ visibility: "private" }).where(eq(s.media.id, String(values.mediaId)));
    return id;
  });
}
const NOT_NULL_DEFAULT = new Set(["minAttendance", "authorName"]);

export async function deleteDoc(r: Resource, id: string) {
  await db.transaction(async (tx) => {
    const table = T(r);
    // Deleting a course cascades to its modules, lessons, etc.; collect them so their translations go too.
    const gone: [string, string][] = [[r.entity, id]];
    if (r.entity === "courses") {
      const [{ n }] = await tx.select({ n: count() }).from(s.enrollments).where(eq(s.enrollments.courseId, id));
      if (n) throw new InputError("This program has enrollments. Archive it instead");
      const mods = await tx.select({ id: s.courseModules.id }).from(s.courseModules).where(eq(s.courseModules.courseId, id));
      gone.push(...mods.map((m) => ["courseModules", m.id] as [string, string]));
      if (mods.length) gone.push(...(await tx.select({ id: s.lessons.id }).from(s.lessons).where(inArray(s.lessons.moduleId, mods.map((m) => m.id)))).map((l) => ["lessons", l.id] as [string, string]));
      gone.push(...(await tx.select({ id: s.materials.id }).from(s.materials).where(eq(s.materials.courseId, id))).map((l) => ["materials", l.id] as [string, string]));
      gone.push(...(await tx.select({ id: s.announcements.id }).from(s.announcements).where(eq(s.announcements.courseId, id))).map((l) => ["announcements", l.id] as [string, string]));
    }
    if (r.key === "courseModules") gone.push(...(await tx.select({ id: s.lessons.id }).from(s.lessons).where(eq(s.lessons.moduleId, id))).map((l) => ["lessons", l.id] as [string, string]));
    if (r.entity === "services") gone.push(...(await tx.select({ id: s.packages.id }).from(s.packages).where(eq(s.packages.serviceId, id))).map((l) => ["packages", l.id] as [string, string]));
    if (r.key === "cohorts") {
      const [{ n }] = await tx.select({ n: count() }).from(s.enrollments).where(eq(s.enrollments.cohortId, id));
      if (n) throw new InputError("This group has enrollments. Archive it instead");
    }
    await tx.delete(table).where(eq(table.id, id));
    for (const [entity, entityId] of gone) await tx.delete(tr).where(and(eq(tr.entity, entity), eq(tr.entityId, entityId)));
  });
}

export async function duplicateDoc(r: Resource, id: string) {
  return db.transaction(async (tx) => {
    const table = T(r);
    const [row] = await tx.select().from(table).where(eq(table.id, id));
    if (!row) throw new InputError("Item no longer exists");
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = row as Record<string, unknown>;
    void _id; void _c; void _u;
    if (typeof rest.key === "string") rest.key = `${rest.key}_copy_${Date.now().toString(36)}`;
    if (typeof rest.name === "string") rest.name = `${rest.name} (copy)`;
    if (typeof rest.fromPath === "string") rest.fromPath = `${rest.fromPath}-copy-${Date.now().toString(36)}`;
    const [copy] = await tx.insert(table).values({ ...rest, status: "draft" } as never).returning({ id: table.id });
    for (const x of await tx.select().from(tr).where(and(eq(tr.entity, r.entity), eq(tr.entityId, id))))
      await tx.insert(tr).values({ entity: r.entity, entityId: copy.id, locale: x.locale, status: "draft", data: x.data, slug: x.slug ? await uniqueSlug(tx, r.entity, x.locale, x.slug, copy.id) : null });
    return copy.id;
  });
}

export async function getDoc(r: Resource, id: string) {
  const table = T(r);
  const [row] = await db.select().from(table).where(and(eq(table.id, id), fixedWhere(r)));
  if (!row) return null;
  const trs = await db.select().from(tr).where(and(eq(tr.entity, r.entity), eq(tr.entityId, id)));
  const tagIds = r.key === "articles" ? (await db.select().from(s.articleTags).where(eq(s.articleTags.articleId, id))).map((x) => x.tagId) : [];
  return { row: { ...row, tags: tagIds } as Record<string, unknown>, tr: Object.fromEntries(trs.map((x) => [x.locale, { status: x.status, slug: x.slug ?? "", data: x.data }])) as TrInput };
}
const fixedWhere = (r: Resource): SQL | undefined => (r.fixed ? and(...Object.entries(r.fixed).map(([k, v]) => eq((r.table as unknown as Record<string, PgColumn>)[k], v))) : undefined);

export async function listDocs(r: Resource, o: { q?: string; status?: string; page?: number; size?: number } = {}) {
  const table = T(r);
  const size = o.size ?? 25;
  const own = (r.table as unknown as Record<string, PgColumn>)[r.title];
  const q = o.q ? `%${o.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const match = q ? or(own ? ilike(own, q) : undefined, sql`exists (select 1 from ${tr} where ${tr.entity} = ${r.entity} and ${tr.entityId} = ${table.id} and ${tr.data}->>'title' ilike ${q})`) : undefined;
  const where = and(fixedWhere(r), o.status ? eq(table.status, o.status) : sql`${table.status} <> 'archived'`, match);
  const [{ n }] = await db.select({ n: count() }).from(table).where(where);
  const rows = await db.select().from(table).where(where).orderBy(asc(table.sortOrder), desc(table.createdAt)).limit(size).offset(((o.page ?? 1) - 1) * size);
  const trs = rows.length ? await db.select().from(tr).where(and(eq(tr.entity, r.entity), inArray(tr.entityId, rows.map((x) => x.id)))) : [];
  return {
    total: n,
    rows: rows.map((row) => {
      const mine = trs.filter((x) => x.entityId === row.id);
      const own = (row as unknown as Record<string, unknown>)[r.title];
      const title = own ? String(own) : String(LOCALES.map((l) => mine.find((x) => x.locale === l)?.data.title).find(Boolean) ?? "—");
      return { id: row.id, status: row.status, title, row: row as unknown as Record<string, unknown>, updatedAt: row.updatedAt, langs: Object.fromEntries(LOCALES.map((l) => [l, mine.find((x) => x.locale === l)?.status ?? "missing"])) as Record<Locale, string> };
    }),
  };
}

export async function relationOptions(r: Resource) {
  const out: Record<string, { id: string; title: string }[]> = {};
  for (const key of new Set(r.fields.map((x) => x.relation).filter((x): x is string => Boolean(x))))
    out[key] = (await listDocs(RESOURCES[key], { size: 500 })).rows.map((x) => ({ id: x.id, title: x.title }));
  return out;
}

export async function reorderDocs(r: Resource, ids: string[]) {
  const table = T(r);
  await db.transaction(async (tx) => {
    // Swap within the slots these rows already hold, so other pages of the list keep their place.
    const slots = (await tx.select({ o: table.sortOrder }).from(table).where(inArray(table.id, ids))).map((x) => x.o).sort((a, b) => a - b);
    const distinct = new Set(slots).size === slots.length;
    for (const [i, id] of ids.entries()) await tx.update(table).set({ sortOrder: distinct ? slots[i] : (slots[0] ?? 0) + i } as never).where(eq(table.id, id));
  });
}

/** Everywhere a file is referenced. A file in use cannot be deleted. */
export async function mediaUsage(id: string): Promise<string[]> {
  const like = `%${id}%`;
  const checks: [string, SQL][] = [
    ["Services", sql`select 1 from services where cover_id = ${id}`], ["Portfolio", sql`select 1 from projects where cover_id = ${id} or video_id = ${id} or ${id}::uuid = any(gallery)`],
    ["Courses", sql`select 1 from courses where cover_id = ${id} or ${id}::uuid = any(gallery)`], ["Blog", sql`select 1 from articles where cover_id = ${id}`],
    ["Testimonials", sql`select 1 from testimonials where photo_id = ${id}`], ["Achievements", sql`select 1 from achievements where image_id = ${id}`],
    ["Learning materials", sql`select 1 from materials where media_id = ${id}`], ["Pages", sql`select 1 from pages where draft::text like ${like} or live::text like ${like}`],
    ["Website settings", sql`select 1 from settings where value::text like ${like}`], ["Rich text", sql`select 1 from translations where data::text like ${like}`],
    ["Bookings", sql`select 1 from bookings where answers::text like ${like}`], ["Leads", sql`select 1 from leads where answers::text like ${like}`],
  ];
  const used: string[] = [];
  for (const [label, q] of checks) {
    const res = (await db.execute(sql`select exists(${q}) as used`)) as unknown as { rows?: { used: boolean }[] } & { used: boolean }[];
    if ((res.rows ?? res)[0]?.used) used.push(label);
  }
  return used;
}