import "server-only";
import { cookies } from "next/headers";
import { inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireStaff } from "./auth";
import { tr, type AdminLang } from "./admin-i18n";
import { can, type Permission } from "./permissions";
import { TZ } from "./time";

/** Per-page guard plus translator. Every admin page calls this first. */
export async function adminPage(perm?: Permission) {
  const user = await requireStaff(perm);
  const lang: AdminLang = (await cookies()).get("admin_lang")?.value === "en" ? "en" : "hy";
  return { user, lang, a: (x: string) => tr(lang, x), can: (p: Permission) => can(user, p), when: (d: Date | null | undefined, time = true) => (d ? new Intl.DateTimeFormat(lang === "hy" ? "hy" : "en-GB", { dateStyle: "medium", ...(time ? { timeStyle: "short" as const } : {}), timeZone: TZ }).format(d) : "—") };
}
export type Search = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export const query = async (p: Search["searchParams"]) => {
  const q = await p;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : "");
  return { one, page: Math.max(1, Math.min(10000, Number(one("page")) || 1)) };
};
export const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

const UUIDS = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/g;
/** File details for every media id found inside a value (row, page sections, settings). */
export async function mediaIn(value: unknown) {
  const ids = [...new Set(JSON.stringify(value ?? "").match(UUIDS) ?? [])];
  return ids.length ? db.select({ id: s.media.id, filename: s.media.filename, mime: s.media.mime }).from(s.media).where(inArray(s.media.id, ids)) : [];
}
