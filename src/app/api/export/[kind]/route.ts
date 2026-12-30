import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { formatAnswer, labelOf } from "@/lib/forms";
import { can, type Permission } from "@/lib/permissions";
import type { FormField } from "@/lib/types";

/** Spreadsheet apps run cells that start with these characters as formulas. */
const cell = (v: unknown) => { const x = v instanceof Date ? v.toISOString() : String(v ?? ""); return `"${(/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""')}"`; };
const answers = (fields: FormField[], a: Record<string, unknown>) => fields.filter((f) => f.type !== "file" && a[f.key] !== undefined).map((f) => `${labelOf(f.label, "hy", f.key)}: ${formatAnswer(f, a[f.key], "hy")}`).join("; ");

const KINDS: Record<string, { perm: Permission; rows: () => Promise<Record<string, unknown>[]> }> = {
  customers: { perm: "crm.read", rows: () => db.select({ name: s.customers.name, email: s.customers.email, phone: s.customers.phone, company: s.customers.company, category: s.customers.category, created: s.customers.createdAt }).from(s.customers).orderBy(desc(s.customers.createdAt)) },
  leads: { perm: "crm.read", rows: async () => (await db.select({ l: s.leads, c: s.customers }).from(s.leads).innerJoin(s.customers, eq(s.customers.id, s.leads.customerId)).orderBy(desc(s.leads.createdAt))).map(({ l, c }) => ({ kind: l.kind, status: l.status, name: c.name, email: c.email, phone: c.phone, answers: answers(l.fields, l.answers), created: l.createdAt })) },
  bookings: { perm: "bookings.read", rows: async () => (await db.select({ b: s.bookings, c: s.customers }).from(s.bookings).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).orderBy(desc(s.bookings.createdAt))).map(({ b, c }) => ({ reference: b.reference, type: b.type, status: b.status, subject: b.subject, name: c.name, email: c.email, phone: c.phone, starts: b.startsAt, total: b.priceTotal, currency: b.currency, answers: answers(b.fields, b.answers), created: b.createdAt })) },
};

export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const k = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
  const u = await getUser();
  if (!k || !can(u, k.perm)) return new Response("Not found", { status: 404 });
  const rows = await k.rows();
  await audit(u!.id, "export", kind, null, `${rows.length} rows`);
  const keys = Object.keys(rows[0] ?? { empty: "" });
  const csv = `\ufeff${[keys.map(cell).join(","), ...rows.map((r) => keys.map((c) => cell(r[c])).join(","))].join("\r\n")}`;
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind}.csv"`, "Cache-Control": "no-store" } });
}
