import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Status, Table, Top } from "@/components/admin/bits";
import { CustomerForm, NoteForm } from "@/components/admin/panels";
import { Timeline } from "@/components/admin/record";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { isUuid } from "@/lib/docs";

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { a, lang, can, when } = await adminPage("crm.read");
  const { id } = await params;
  const [c] = isUuid(id) ? await db.select().from(s.customers).where(eq(s.customers.id, id)) : [];
  if (!c) notFound();
  const [bookings, leads, mails] = await Promise.all([db.select().from(s.bookings).where(eq(s.bookings.customerId, id)).orderBy(desc(s.bookings.createdAt)), db.select().from(s.leads).where(eq(s.leads.customerId, id)).orderBy(desc(s.leads.createdAt)), db.select().from(s.notifications).where(eq(s.notifications.toEmail, c.email)).orderBy(desc(s.notifications.createdAt)).limit(30)]);
  return (
    <>
      <Top title={c.name}><a className="btn" href={`mailto:${c.email}`}>{c.email}</a><Link className="btn" href="/admin/customers">{a("Back")}</Link></Top>
      <div className="cols">
        <div className="stack">
          <h2>{a("Requests")}</h2>
          <Table lang={lang} head={["Request", "Status", "Received"]} rows={[...bookings.map((b) => ({ key: b.id, at: b.createdAt, cells: [<Link key="l" className="title" href={`/admin/bookings/${b.id}`}>{b.subject}</Link>, <Status key="s" lang={lang} s={b.status} />, when(b.createdAt)] })), ...leads.map((l) => ({ key: l.id, at: l.createdAt, cells: [<Link key="l" className="title" href={`/admin/leads/${l.id}`}>{a(l.kind)}</Link>, <Status key="s" lang={lang} s={l.status} />, when(l.createdAt)] }))].sort((x, y) => y.at.getTime() - x.at.getTime())} />
          <section className="panel"><h2>{a("History")}</h2><Timeline lang={lang} when={when} where={eq(s.activity.customerId, id)} /></section>
        </div>
        <aside className="stack">
          {can("crm.write") && <><CustomerForm id={id} value={{ name: c.name, phone: c.phone ?? "", company: c.company ?? "", category: c.category ?? "", archived: c.archived }} /><section className="panel"><h2>{a("Internal notes")}</h2><NoteForm target={{ customerId: id }} /></section></>}
          <section className="panel"><h2>{a("Emails")}</h2>{mails.length ? <ul className="log">{mails.map((m) => <li key={m.id}>{m.subject}<p className="small"><Status lang={lang} s={m.status} /> <span className="mute">{when(m.createdAt)}</span></p></li>)}</ul> : <p className="mute">{a("Nothing here yet")}</p>}</section>
        </aside>
      </div>
    </>
  );
}
