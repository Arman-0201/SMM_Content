import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { Status, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage, query, type Search } from "@/lib/admin";
import { integrations } from "@/lib/env";
import { getSettings } from "@/lib/settings";

/** Every number is counted from stored rows at request time. */
export default async function Dashboard({ searchParams }: Search) {
  const { a, can, lang, when } = await adminPage();
  const { one } = await query(searchParams);
  const now = new Date(), month = new Date(now.getTime() - 30 * 864e5);
  const n = async (q: PromiseLike<{ n: number }[]>) => (await q)[0].n;
  const b = s.bookings;
  const kpis: { label: string; href: string; value: number }[] = [];
  const add = async (ok: boolean, label: string, href: string, q: () => PromiseLike<{ n: number }[]>) => { if (ok) kpis.push({ label, href, value: await n(q()) }); };
  if (can("crm.read") || can("bookings.read")) kpis.push({ label: "Total inquiries", href: can("crm.read") ? "/admin/leads" : "/admin/bookings", value: (await n(db.select({ n: count() }).from(s.leads))) + (await n(db.select({ n: count() }).from(b))) });
  await add(can("bookings.read"), "Pending bookings", "/admin/bookings?status=pending", () => db.select({ n: count() }).from(b).where(eq(b.status, "pending")));
  await add(can("bookings.read"), "Approved bookings", "/admin/bookings?status=approved", () => db.select({ n: count() }).from(b).where(eq(b.status, "approved")));
  await add(can("bookings.read"), "Upcoming appointments", "/admin/calendar", () => db.select({ n: count() }).from(b).where(and(eq(b.blocksCalendar, true), gte(b.startsAt, now))));
  await add(can("payments.read"), "Pending payments", "/admin/bookings?status=awaiting_payment", () => db.select({ n: count() }).from(b).where(inArray(b.status, ["awaiting_payment", "partially_paid"])));
  await add(can("education.read"), "Active courses", "/admin/c/courses", () => db.select({ n: count() }).from(s.courses).where(eq(s.courses.status, "published")));
  await add(can("education.read"), "Students", "/admin/students", () => db.select({ n: count() }).from(s.users).innerJoin(s.roles, eq(s.roles.id, s.users.roleId)).where(eq(s.roles.key, "student")));
  await add(can("education.read"), "New enrollments (30 days)", "/admin/enrollments", () => db.select({ n: count() }).from(s.enrollments).where(gte(s.enrollments.createdAt, month)));
  await add(can("content.read"), "Published projects", "/admin/c/projects", () => db.select({ n: count() }).from(s.projects).where(eq(s.projects.status, "published")));

  const waiting = can("bookings.read") ? await db.select({ b, name: s.customers.name }).from(b).innerJoin(s.customers, eq(s.customers.id, b.customerId)).where(and(eq(b.archived, false), inArray(b.status, ["pending", "under_review"]))).orderBy(b.createdAt).limit(8) : [];
  const log = can("audit.read") ? await db.select({ l: s.auditLogs, name: s.users.name }).from(s.auditLogs).leftJoin(s.users, eq(s.users.id, s.auditLogs.userId)).orderBy(desc(s.auditLogs.createdAt)).limit(10) : [];
  const todo: [string, string][] = [];
  if (can("settings.read")) {
    const env = integrations(), st = await getSettings();
    const [{ n: rules }] = await db.select({ n: count() }).from(s.availabilityRules).where(sql`status = 'published'`);
    const [{ n: work }] = await db.select({ n: count() }).from(s.projects);
    if (!env.email) todo.push(["Email delivery", "/admin/integrations"]);
    if (!st.brand.portraitId) todo.push(["portraitId", "/admin/branding"]);
    if (!st.brand.taglinePublished) todo.push(["tagline", "/admin/branding"]);
    if (!st.contact.email && !st.contact.phone) todo.push(["contact", "/admin/settings"]);
    if (!rules) todo.push(["Working hours", "/admin/c/availabilityRules"]);
    if (!work) todo.push(["Portfolio", "/admin/c/projects/new"]);
    if (!st.payments.offlineEnabled && !(st.payments.idramEnabled && env.idram)) todo.push(["payments", "/admin/settings"]);
  }
  return (
    <div className="stack">
      <Top title={a("Dashboard")} />
      {one("denied") && <p className="note bad">{a("You do not have permission to open that page.")}</p>}
      <div className="kpis">{kpis.map((k) => <Link key={k.label} href={k.href}><strong>{k.value}</strong>{a(k.label)}</Link>)}</div>
      <div className="cols">
        <div className="stack">
          {can("bookings.read") && <section className="panel"><h2>{a("Needs your reply")}</h2>{waiting.length ? <div className="table-wrap"><table><tbody>{waiting.map(({ b: x, name }) => <tr key={x.id}><td><Link className="title" href={`/admin/bookings/${x.id}`}>{x.subject}</Link><br /><span className="mute small">{name} · {when(x.createdAt)}</span></td><td><Status lang={lang} s={x.status} /></td></tr>)}</tbody></table></div> : <p className="mute">{a("Nothing here yet")}</p>}</section>}
          {can("audit.read") && <section className="panel"><h2>{a("Recent activity")}</h2>{log.length ? <ul className="log">{log.map(({ l, name }) => <li key={l.id}>{name ?? "—"}: {l.action} · {a(l.entity)} <span className="mute small">{when(l.createdAt)}</span></li>)}</ul> : <p className="mute">{a("Nothing here yet")}</p>}</section>}
        </div>
        {todo.length > 0 && <aside className="panel"><h2>{a("Set-up still to do")}</h2><ul>{todo.map(([t, h]) => <li key={t}><Link href={h}>{a(t)}</Link></li>)}</ul></aside>}
      </div>
    </div>
  );
}
