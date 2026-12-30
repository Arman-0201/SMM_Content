import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import { Filters, Pager, Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";

const SIZE = 50;
export default async function Audit({ searchParams }: Search) {
  const { a, lang, when } = await adminPage("audit.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), l = s.auditLogs;
  const where = and(q ? or(ilike(l.action, like(q)), ilike(l.entity, like(q)), ilike(l.detail, like(q)), ilike(s.users.name, like(q))) : undefined);
  const [[{ n }], rows] = await Promise.all([db.select({ n: count() }).from(l).leftJoin(s.users, eq(s.users.id, l.userId)).where(where), db.select({ l, name: s.users.name }).from(l).leftJoin(s.users, eq(s.users.id, l.userId)).where(where).orderBy(desc(l.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  return (
    <>
      <Top title={a("Audit log")} />
      <Filters lang={lang} q={q} />
      <Table lang={lang} filtered={Boolean(q)} head={["Date", "Who", "Action", "Item", "Details"]} rows={rows.map(({ l: x, name }) => ({ key: x.id, cells: [<span key="d" className="mute small">{when(x.createdAt)}</span>, name ?? a("System"), x.action, a(x.entity), x.detail ?? "—"] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q }} path="/admin/audit" />
    </>
  );
}
