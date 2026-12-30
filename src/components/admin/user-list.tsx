import { and, count, desc, eq, ilike, ne, or } from "drizzle-orm";
import Link from "next/link";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";
import { Filters, Pager, Table, Top } from "./bits";

const SIZE = 30;
export async function UserList({ searchParams, students }: Search & { students: boolean }) {
  const { a, lang, can, when } = await adminPage(students ? "education.read" : "users.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), u = s.users;
  const where = and((students ? eq : ne)(s.roles.key, "student"), q ? or(ilike(u.name, like(q)), ilike(u.email, like(q))) : undefined);
  const [[{ n }], rows] = await Promise.all([db.select({ n: count() }).from(u).innerJoin(s.roles, eq(s.roles.id, u.roleId)).where(where), db.select({ u, role: s.roles.name }).from(u).innerJoin(s.roles, eq(s.roles.id, u.roleId)).where(where).orderBy(desc(u.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  const path = students ? "/admin/students" : "/admin/users";
  const add = can(students ? "education.write" : "users.write") && <Link className="btn solid" href={`/admin/users/new${students ? "?student=1" : ""}`}>{a("Add new")}</Link>;
  return (
    <>
      <Top title={a(students ? "Students" : "Users")}>{add}</Top>
      <Filters lang={lang} q={q} />
      <Table lang={lang} filtered={Boolean(q)} empty={add} head={["Name", "Email", "Role", "Status", "Last login"]} rows={rows.map(({ u: x, role }) => ({ key: x.id, cells: [<Link key="n" className="title" href={`/admin/users/${x.id}`}>{x.name}</Link>, x.email, role, <span key="s" className={`tag ${x.disabled ? "bad" : x.emailVerifiedAt ? "good" : "warn"}`}>{a(x.disabled ? "Disabled" : x.emailVerifiedAt ? "Active" : "pending")}</span>, <span key="d" className="mute small">{x.lastLoginAt ? when(x.lastLoginAt) : a("Never")}</span>] }))} />
      <Pager lang={lang} page={page} total={n} size={SIZE} params={{ q }} path={path} />
    </>
  );
}
