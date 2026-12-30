import { and, count, desc, eq, ilike } from "drizzle-orm";
import Link from "next/link";
import { Filters, Pager, Status, Table, Top } from "@/components/admin/bits";
import { ResendButton } from "@/components/admin/panels";
import { db, schema as s } from "@/db";
import { adminPage, like, query, type Search } from "@/lib/admin";
import { integrations } from "@/lib/env";

const SIZE = 40;
export default async function Notifications({ searchParams }: Search) {
  const { a, lang, can, when } = await adminPage("settings.read");
  const { one, page } = await query(searchParams);
  const q = one("q"), status = one("status"), n = s.notifications;
  const where = and(status ? eq(n.status, status) : undefined, q ? ilike(n.toEmail, like(q)) : undefined);
  const [[{ c }], rows] = await Promise.all([db.select({ c: count() }).from(n).where(where), db.select().from(n).where(where).orderBy(desc(n.createdAt)).limit(SIZE).offset((page - 1) * SIZE)]);
  return (
    <>
      <Top title={a("Notifications")}><Link className="btn" href="/admin/c/emailTemplates">{a("Email templates")}</Link></Top>
      {!integrations().email && <p className="note bad" style={{ marginBottom: "1rem" }}>{a("Email is not configured, so no message was sent.")} <Link href="/admin/integrations">{a("Integrations")}</Link></p>}
      <Filters lang={lang} q={q} selects={[{ name: "status", label: "Status", value: status, options: ["sent", "failed", "not_configured"].map((x) => [x, a(x)]) }]} />
      <Table lang={lang} filtered={Boolean(q || status)} head={["Subject", "To", "Status", "Date", "Actions"]} rows={rows.map((m) => ({ key: m.id, cells: [<details key="d"><summary>{m.subject}</summary><p className="pre small">{m.body}</p></details>, m.toEmail, <span key="s"><Status lang={lang} s={m.status} />{m.error && <><br /><span className="mute small">{m.error}</span></>}</span>, <span key="t" className="mute small">{when(m.createdAt)}</span>, m.status !== "sent" && can("settings.write") && !m.body.includes("[link hidden]") ? <ResendButton key="r" id={m.id} /> : "—"] }))} />
      <Pager lang={lang} page={page} total={c} size={SIZE} params={{ q, status }} path="/admin/notifications" />
    </>
  );
}
