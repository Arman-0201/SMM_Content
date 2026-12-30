import { and, count, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import Link from "next/link";
import { Filters, Pager, Status, Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";

const SIZE = 30;
export default async function Leads({ searchParams }: Search) {
  const { a, lang, when } = await adminPage("crm.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), status = one("status"), kind = one("kind"), l = s.leads, c = s.customers;
  const where = and(status ? eq(l.status, status) : ne(l.status, "archived"), kind ? eq(l.kind, kind) : undefined, q ? or(ilike(c.name, like(q)), ilike(c.email, like(q)), ilike(c.company, like(q)), sql`${l.answers}::text ilike ${like(q)}`) : undefined);
  const [[{ n }], rows] = await Promise.all([db.select({ n: count() }).from(l).innerJoin(c, eq(c.id, l.customerId)).where(where), db.select({ l, c }).from(l).innerJoin(c, eq(c.id, l.customerId)).where(where).orderBy(desc(l.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  return (
    <>
      <Top title={a(kind === "brief" ? "Business briefs" : kind === "contact" ? "Contact inquiries" : "Leads")}><a className="btn" href="/api/export/leads" download>{a("Export CSV")}</a></Top>
      <Filters lang={lang} q={q} selects={[{ name: "kind", label: "Type", value: kind, options: [["contact", a("contact")], ["brief", a("brief")]] }, { name: "status", label: "Status", value: status, options: ["new", "in_progress", "won", "lost", "archived"].map((x) => [x, a(x)]) }]} />
      <Table lang={lang} filtered={Boolean(q || status)} head={["Customer", "Type", "Request", "Status", "Received"]} rows={rows.map(({ l: x, c: y }) => ({ key: x.id, cells: [<span key="c"><Link className="title" href={`/admin/leads/${x.id}`}>{y.name}</Link><br /><span className="mute small">{y.email}</span></span>, a(x.kind), String(x.answers.business_name ?? x.answers.message ?? "").slice(0, 90), <Status key="s" lang={lang} s={x.status} />, <span key="d" className="mute small">{when(x.createdAt)}</span>] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q, status, kind }} path="/admin/leads" />
    </>
  );
}
