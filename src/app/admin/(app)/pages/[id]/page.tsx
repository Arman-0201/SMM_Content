import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Top } from "@/components/admin/bits";
import { PageBuilder } from "@/components/admin/builder";
import { db, schema as s } from "@/db";
import { adminPage, mediaIn } from "@/lib/admin";
import { isUuid, type TrInput } from "@/lib/docs";

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { a, can } = await adminPage("content.read");
  const [p] = isUuid(id) ? await db.select().from(s.pages).where(eq(s.pages.id, id)) : [];
  if (id !== "new" && !p) notFound();
  const trs = p ? await db.select().from(s.translations).where(and(eq(s.translations.entity, "pages"), eq(s.translations.entityId, id))) : [];
  const tr = Object.fromEntries(trs.map((t) => [t.locale, { status: t.status, slug: "", data: t.data }])) as TrInput;
  return (
    <>
      <Top title={p ? String(tr.hy?.data.title ?? tr.en?.data.title ?? p.key) : `${a("Pages")}: ${a("Add new")}`}><Link className="btn" href="/admin/pages">{a("Back")}</Link></Top>
      <PageBuilder key={id} canWrite={can("content.write")} media={await mediaIn([p?.draft, p?.live])} page={{ id: p?.id ?? null, key: p?.key ?? "", system: p?.system ?? false, status: p?.status ?? "draft", sections: p?.draft ?? [], differs: Boolean(p && JSON.stringify(p.draft) !== JSON.stringify(p.live)), tr }} />
    </>
  );
}
