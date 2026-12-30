import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Status, Table, Top } from "@/components/admin/bits";
import { UserForm } from "@/components/admin/panels";
import { db, schema as s } from "@/db";
import { adminPage, query, type Search } from "@/lib/admin";
import { isUuid } from "@/lib/docs";

export default async function UserPage({ params, searchParams }: Search & { params: Promise<{ id: string }> }) {
  const { a, lang, can, when, user } = await adminPage();
  const { id } = await params;
  const roles = await db.select().from(s.roles).orderBy(s.roles.createdAt);
  const student = roles.find((r) => r.key === "student")!;
  const [u] = isUuid(id) ? await db.select().from(s.users).where(eq(s.users.id, id)) : [];
  if (id !== "new" && !u) notFound();
  const isStudent = u ? u.roleId === student.id : (await query(searchParams)).one("student") === "1";
  if (!can(isStudent ? "education.read" : "users.read") && !can("users.read")) redirect("/admin?denied=1");
  const manage = can("users.write");
  const allowed = manage ? roles.filter((r) => user.roleKey === "super_admin" || r.key !== "super_admin") : [student];
  const enr = u ? await db.select({ e: s.enrollments, b: s.bookings }).from(s.enrollments).innerJoin(s.bookings, eq(s.bookings.id, s.enrollments.bookingId)).where(eq(s.enrollments.userId, u.id)).orderBy(desc(s.enrollments.createdAt)) : [];
  const editable = manage || (isStudent && can("education.write"));
  return (
    <div className="stack">
      <Top title={u?.name ?? a("Add new")}><Link className="btn" href={isStudent ? "/admin/students" : "/admin/users"}>{a("Back")}</Link></Top>
      {editable ? <UserForm key={u?.updatedAt.getTime() ?? "new"} canInvite roles={allowed.map((r) => ({ id: r.id, name: r.name }))} user={{ id: u?.id ?? null, name: u?.name ?? "", email: u?.email ?? "", roleId: u?.roleId ?? (isStudent ? student.id : allowed[0].id), disabled: u?.disabled ?? false, verified: Boolean(u?.emailVerifiedAt) }} /> : <p>{u?.email}</p>}
      {isStudent && u && can("education.read") && <><h2>{a("Enrollments")}</h2><Table lang={lang} head={["Program", "Status", "Received"]} rows={enr.map(({ e, b }) => ({ key: e.id, cells: [<Link key="l" className="title" href={`/admin/enrollments/${e.id}`}>{b.subject}</Link>, <Status key="s" lang={lang} s={e.status} />, when(e.createdAt)] }))} /></>}
    </div>
  );
}
