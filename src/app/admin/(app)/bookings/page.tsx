import { and, count, desc, eq, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { Filters, Pager, Status, statusText, Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";
import { tType } from "@/lib/i18n";
import { BOOKING_STATUSES, BOOKING_TYPES } from "@/lib/types";

const SIZE = 30;
export default async function Bookings({ searchParams }: Search) {
  const { a, lang, when } = await adminPage("bookings.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), status = one("status"), type = one("type"), archived = one("archived") === "1", b = s.bookings, c = s.customers;
  const where = and(eq(b.archived, archived), status ? eq(b.status, status) : undefined, type ? eq(b.type, type) : undefined, q ? or(ilike(b.reference, like(q)), ilike(b.subject, like(q)), ilike(c.name, like(q)), ilike(c.email, like(q)), ilike(c.phone, like(q))) : undefined);
  const base = db.select({ b, c }).from(b).innerJoin(c, eq(c.id, b.customerId)).where(where);
  const [[{ n }], rows] = await Promise.all([db.select({ n: count() }).from(b).innerJoin(c, eq(c.id, b.customerId)).where(where), base.orderBy(desc(b.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  return (
    <>
      <Top title={a("Bookings")}><a className="btn" href="/api/export/bookings" download>{a("Export CSV")}</a><Link className="btn" href="/admin/calendar">{a("Calendar")}</Link></Top>
      <Filters lang={lang} q={q} selects={[{ name: "status", label: "Status", value: status, options: BOOKING_STATUSES.map((x) => [x, statusText(lang, x)]) }, { name: "type", label: "Type", value: type, options: BOOKING_TYPES.map((x) => [x, tType(lang, x)]) }, { name: "archived", label: "Archived", value: archived ? "1" : "", options: [["1", a("Archived")]] }]} />
      <Table lang={lang} filtered={Boolean(q || status || type || archived)} head={["Request", "Customer", "Type", "Date", "Status", "Received"]} rows={rows.map(({ b: x, c: y }) => ({ key: x.id, cells: [
        <span key="r"><Link className="title" href={`/admin/bookings/${x.id}`}>{x.subject}</Link><br /><span className="mute small">{x.reference}</span></span>, <span key="c">{y.name}<br /><span className="mute small">{y.email}</span></span>, tType(lang, x.type), when(x.startsAt), <Status key="s" lang={lang} s={x.status} />, <span key="d" className="mute small">{when(x.createdAt)}</span>] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q, status, type, archived: archived ? "1" : "" }} path="/admin/bookings" />
    </>
  );
}
