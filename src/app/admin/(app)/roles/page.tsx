import { Top } from "@/components/admin/bits";
import { RoleForm } from "@/components/admin/panels";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { MODULES } from "@/lib/permissions";

export default async function Roles() {
  const { a, user } = await adminPage("users.read");
  const roles = await db.select().from(s.roles).orderBy(s.roles.createdAt);
  const boss = user.roleKey === "super_admin";
  return (
    <div className="stack">
      <Top title={a("Roles and permissions")} />
      {!boss && <p className="note">{a("Only a Super Admin can change roles.")}</p>}
      {roles.filter((r) => r.key !== "student").map((r) => <RoleForm key={`${r.id}${r.updatedAt.getTime()}`} role={{ id: r.id, name: r.name, permissions: r.permissions, system: r.system }} modules={MODULES} locked={!boss || r.key === "super_admin"} />)}
      {boss && <><h2>{a("Add new")}</h2><RoleForm role={{ id: null, name: "", permissions: [], system: false }} modules={MODULES} locked={false} /></>}
    </div>
  );
}
