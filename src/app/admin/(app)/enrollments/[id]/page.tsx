import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Status, Top } from "@/components/admin/bits";
import { AttendanceRow, IssueForm, ProgressForm, RevokeButton } from "@/components/admin/panels";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { certificateBlockers } from "@/lib/certificates";
import { isUuid } from "@/lib/docs";

export default async function EnrollmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { a, lang, can, when } = await adminPage("education.read");
  const { id } = await params;
  const [r] = isUuid(id) ? await db.select({ e: s.enrollments, b: s.bookings, c: s.customers, g: s.cohorts }).from(s.enrollments).innerJoin(s.bookings, eq(s.bookings.id, s.enrollments.bookingId)).innerJoin(s.customers, eq(s.customers.id, s.bookings.customerId)).leftJoin(s.cohorts, eq(s.cohorts.id, s.enrollments.cohortId)).where(eq(s.enrollments.id, id)) : [];
  if (!r) notFound();
  const write = can("education.write");
  const [sessions, marks, notes, certs, templates, blockers] = await Promise.all([
    r.g ? db.select().from(s.classSessions).where(eq(s.classSessions.cohortId, r.g.id)).orderBy(asc(s.classSessions.startsAt)) : [], db.select().from(s.attendance).where(eq(s.attendance.enrollmentId, id)),
    db.select().from(s.progressNotes).where(eq(s.progressNotes.enrollmentId, id)).orderBy(desc(s.progressNotes.createdAt)), db.select().from(s.certificates).where(eq(s.certificates.enrollmentId, id)),
    db.select({ id: s.certificateTemplates.id, title: s.certificateTemplates.name }).from(s.certificateTemplates).where(eq(s.certificateTemplates.status, "published")), certificateBlockers(id),
  ]);
  return (
    <>
      <Top title={r.c.name}><Status lang={lang} s={r.e.status} /><Link className="btn" href="/admin/enrollments">{a("Back")}</Link></Top>
      <div className="cols">
        <div className="stack">
          <section className="panel"><h2>{a("Attendance")}</h2>{sessions.length ? sessions.map((x) => write ? <AttendanceRow key={x.id} enrollmentId={id} sessionId={x.id} present={marks.find((m) => m.sessionId === x.id)?.present ?? null} label={`${x.title} · ${when(x.startsAt)}`} /> : <p key={x.id}>{marks.find((m) => m.sessionId === x.id)?.present ? "✓" : "—"} {x.title} · {when(x.startsAt)}</p>) : <p className="mute">{a("No classes scheduled for this group.")}</p>}</section>
          <section className="panel"><h2>{a("Progress notes")}</h2>{write && <ProgressForm id={id} />}<ul className="log">{notes.map((n) => <li key={n.id}><p className="pre">{n.body}</p><p className="mute small">{when(n.createdAt)}{n.shared && ` · ${a("Shared")}`}</p></li>)}</ul></section>
        </div>
        <aside className="stack">
          <section className="panel"><dl className="dl"><dt>{a("Program")}</dt><dd>{r.b.subject}</dd><dt>{a("Group")}</dt><dd>{r.g?.name ?? "—"}</dd><dt>{a("Email")}</dt><dd>{r.c.email}</dd><dt>{a("Booking")}</dt><dd><Status lang={lang} s={r.b.status} /></dd></dl>{can("bookings.read") && <Link href={`/admin/bookings/${r.b.id}`}>{a("Booking")}</Link>}{r.e.userId && <Link href={`/admin/users/${r.e.userId}`}>{a("Student access")}</Link>}</section>
          <section className="panel"><h2>{a("Certificates")}</h2>{certs.map((c) => <div key={c.id} className="row"><a href={`/${c.locale}/certificate/${c.code}`} target="_blank">{c.code}</a>{c.revokedAt ? <span className="tag bad">{a("Revoked")}</span> : write && <RevokeButton id={c.id} />}</div>)}{write && <IssueForm id={id} locale={r.b.locale} templates={templates} blockers={blockers} />}</section>
        </aside>
      </div>
    </>
  );
}
