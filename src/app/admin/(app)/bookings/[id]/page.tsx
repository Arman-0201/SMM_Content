import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Status, Top } from "@/components/admin/bits";
import { BookingControls, NoteForm, RefundButton } from "@/components/admin/panels";
import { Answers, Timeline } from "@/components/admin/record";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { fmtMoney, paidTotal } from "@/lib/booking";
import { manualMoves } from "@/lib/booking-rules";
import { isUuid } from "@/lib/docs";
import { tType } from "@/lib/i18n";
import { toLocalInput, TZ } from "@/lib/time";

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { a, lang, can, when } = await adminPage("bookings.read");
  const { id } = await params;
  const [r] = isUuid(id) ? await db.select({ b: s.bookings, c: s.customers }).from(s.bookings).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).where(eq(s.bookings.id, id)) : [];
  if (!r) notFound();
  const { b, c } = r;
  const [pays, mails, paid, [enr]] = await Promise.all([
    can("payments.read") ? db.select().from(s.payments).where(eq(s.payments.bookingId, id)).orderBy(desc(s.payments.createdAt)) : [],
    db.select().from(s.notifications).where(eq(s.notifications.bookingId, id)).orderBy(desc(s.notifications.createdAt)), paidTotal(id),
    db.select().from(s.enrollments).where(eq(s.enrollments.bookingId, id)),
  ]);
  return (
    <>
      <Top title={b.subject}><Status lang={lang} s={b.status} /><Link className="btn" href="/admin/bookings">{a("Back")}</Link></Top>
      <div className="cols">
        <div className="stack">
          <Answers lang={lang} fields={b.fields} answers={b.answers} />
          <BookingControls version={`${b.status}${b.updatedAt.getTime()}`} b={{ id, status: b.status, when: toLocalInput(b.startsAt, TZ), durationMin: b.startsAt && b.endsAt ? (b.endsAt.getTime() - b.startsAt.getTime()) / 60000 : 60, priceTotal: b.priceTotal, deposit: b.deposit, currency: b.currency, archived: b.archived }} moves={manualMoves(b)} perms={{ write: can("bookings.write"), pay: can("payments.write") }} />
          <section className="panel"><h2>{a("History")}</h2><Timeline lang={lang} when={when} where={eq(s.activity.bookingId, id)} /></section>
        </div>
        <aside className="stack">
          <section className="panel"><h2>{a("Customer")}</h2><dl className="dl">
            <dt>{a("Name")}</dt><dd>{can("crm.read") ? <Link href={`/admin/customers/${c.id}`}>{c.name}</Link> : c.name}</dd><dt>{a("Email")}</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd>{c.phone && <><dt>{a("Phone")}</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd></>}{c.preferredContact && <><dt>{a("Prefers")}</dt><dd>{a(c.preferredContact)}</dd></>}
            <dt>{a("Language")}</dt><dd>{b.locale.toUpperCase()}</dd></dl></section>
          <section className="panel"><h2>{a("Request")}</h2><dl className="dl"><dt>{a("Reference")}</dt><dd>{b.reference}</dd><dt>{a("Type")}</dt><dd>{tType(lang, b.type)}</dd><dt>{a("Received")}</dt><dd>{when(b.createdAt)}</dd><dt>{a("Schedule")}</dt><dd>{b.startsAt ? when(b.startsAt) : a("No time set")}</dd>{b.priceTotal != null && <><dt>{a("Total price")}</dt><dd>{fmtMoney(b.priceTotal, b.currency)}</dd></>}<dt>{a("Paid")}</dt><dd>{fmtMoney(paid, b.currency)}</dd></dl>
            <a href={`/${b.locale}/request/${b.publicToken}`} target="_blank">{a("Customer page")}</a>{enr && can("education.read") && <Link href={`/admin/enrollments/${enr.id}`}>{a("Enrollments")}</Link>}</section>
          {pays.length > 0 && <section className="panel"><h2>{a("Payment")}</h2><ul className="log">{pays.map((p) => <li key={p.id}>{fmtMoney(p.amount, p.currency)} · {p.provider} · <Status lang={lang} s={p.status} /><p className="mute small">{when(p.paidAt ?? p.createdAt)} {p.transactionRef}</p>{p.status === "paid" && can("payments.write") && <RefundButton id={p.id} />}</li>)}</ul></section>}
          <section className="panel"><h2>{a("Internal notes")}</h2>{can("bookings.write") && <NoteForm target={{ bookingId: id }} />}</section>
          <section className="panel"><h2>{a("Emails")}</h2>{mails.length ? <ul className="log">{mails.map((m) => <li key={m.id}>{m.subject}<p className="small"><Status lang={lang} s={m.status} /> <span className="mute">{when(m.createdAt)}</span></p></li>)}</ul> : <p className="mute">{a("Nothing here yet")}</p>}</section>
        </aside>
      </div>
    </>
  );
}
