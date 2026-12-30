import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { Filters, Pager, Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";

const SIZE = 30;
export default async function Customers({ searchParams }: Search) {
  const { a, lang, when } = await adminPage("crm.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), archived = one("archived") === "1", c = s.customers;
  const where = and(eq(c.archived, archived), q ? or(ilike(c.name, like(q)), ilike(c.email, like(q)), ilike(c.phone, like(q)), ilike(c.company, like(q)), ilike(c.category, like(q))) : undefined);
  const [[{ n }], rows] = await Promise.all([db.select({ n: count() }).from(c).where(where), db.select().from(c).where(where).orderBy(desc(c.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  return (
    <>
      <Top title={a("Customers")}><a className="btn" href="/api/export/customers" download>{a("Export CSV")}</a></Top>
      <Filters lang={lang} q={q} selects={[{ name: "archived", label: "Archived", value: archived ? "1" : "", options: [["1", a("Archived")]] }]} />
      <Table lang={lang} filtered={Boolean(q || archived)} head={["Name", "Email", "Phone", "Company", "Category", "Received"]} rows={rows.map((x) => ({ key: x.id, cells: [<Link key="n" className="title" href={`/admin/customers/${x.id}`}>{x.name}</Link>, x.email, x.phone ?? "—", x.company ?? "—", x.category ?? "—", <span key="d" className="mute small">{when(x.createdAt)}</span>] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q, archived: archived ? "1" : "" }} path="/admin/customers" />
    </>
  );
}
