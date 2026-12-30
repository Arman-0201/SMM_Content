import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Status, Top } from "@/components/admin/bits";
import { LeadForm, NoteForm } from "@/components/admin/panels";
import { Answers, Timeline } from "@/components/admin/record";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { isUuid } from "@/lib/docs";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { a, lang, can, when } = await adminPage("crm.read");
  const { id } = await params;
  const [r] = isUuid(id) ? await db.select({ l: s.leads, c: s.customers }).from(s.leads).innerJoin(s.customers, eq(s.customers.id, s.leads.customerId)).where(eq(s.leads.id, id)) : [];
  if (!r) notFound();
  return (
    <>
      <Top title={`${a(r.l.kind)}: ${r.c.name}`}><Status lang={lang} s={r.l.status} /><Link className="btn" href="/admin/leads">{a("Back")}</Link></Top>
      <div className="cols">
        <div className="stack"><Answers lang={lang} fields={r.l.fields} answers={r.l.answers} /><section className="panel"><h2>{a("Internal notes")}</h2>{can("crm.write") && <NoteForm target={{ leadId: id }} />}<Timeline lang={lang} when={when} where={eq(s.activity.leadId, id)} /></section></div>
        <aside className="stack"><section className="panel"><h2>{a("Customer")}</h2><dl className="dl"><dt>{a("Name")}</dt><dd><Link href={`/admin/customers/${r.c.id}`}>{r.c.name}</Link></dd><dt>{a("Email")}</dt><dd><a href={`mailto:${r.c.email}`}>{r.c.email}</a></dd>{r.c.phone && <><dt>{a("Phone")}</dt><dd><a href={`tel:${r.c.phone}`}>{r.c.phone}</a></dd></>}<dt>{a("Received")}</dt><dd>{when(r.l.createdAt)}</dd></dl></section>
          {can("crm.write") && <LeadForm id={id} status={r.l.status} category={r.l.category ?? ""} />}</aside>
      </div>
    </>
  );
}
