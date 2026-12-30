import { desc, ilike, or } from "drizzle-orm";
import Link from "next/link";
import { Filters, Table, Top } from "@/components/admin/bits";
import { RevokeButton } from "@/components/admin/panels";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";

export default async function Certificates({ searchParams }: Search) {
  const { a, lang, can, when } = await adminPage("education.read");
  const q = (await query(searchParams)).one("q"), c = s.certificates;
  const rows = await db.select().from(c).where(q ? or(ilike(c.code, like(q)), ilike(c.studentName, like(q)), ilike(c.courseTitle, like(q))) : undefined).orderBy(desc(c.issuedAt)).limit(200);
  return (
    <>
      <Top title={a("Certificates")}><Link className="btn" href="/admin/enrollments?status=completed">{a("Enrollments")}</Link></Top>
      <Filters lang={lang} q={q} />
      <Table lang={lang} filtered={Boolean(q)} empty={<p className="mute">{a("Certificates are issued from the student's enrollment page.")}</p>} head={["Reference", "Student", "Program", "Date", "Status", "Actions"]} rows={rows.map((x) => ({ key: x.id, cells: [<a key="c" className="title" href={`/${x.locale}/certificate/${x.code}`} target="_blank">{x.code}</a>, x.studentName, x.courseTitle, when(x.issuedAt, false), <span key="s" className={`tag ${x.revokedAt ? "bad" : "good"}`}>{a(x.revokedAt ? "Revoked" : "Valid")}</span>, !x.revokedAt && can("education.write") ? <RevokeButton key="r" id={x.id} /> : "—"] }))} />
    </>
  );
}
