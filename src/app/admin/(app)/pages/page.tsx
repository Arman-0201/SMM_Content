import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { Table, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { LOCALES } from "@/lib/types";

export default async function Pages() {
  const { a, lang, can, when } = await adminPage("content.read");
  const [pages, trs] = await Promise.all([db.select().from(s.pages).orderBy(asc(s.pages.sortOrder), asc(s.pages.createdAt)), db.select().from(s.translations).where(eq(s.translations.entity, "pages"))]);
  const add = can("content.write") && <Link className="btn solid" href="/admin/pages/new">{a("Add new")}</Link>;
  return (
    <>
      <Top title={a("Pages")}>{add}</Top>
      <Table lang={lang} empty={add} head={["Title", "Path", "Languages", "Status", "Updated"]} rows={pages.map((p) => {
        const mine = trs.filter((t) => t.entityId === p.id);
        return { key: p.id, cells: [<Link key="t" className="title" href={`/admin/pages/${p.id}`}>{String(LOCALES.map((l) => mine.find((m) => m.locale === l)?.data.title).find(Boolean) ?? p.key)}</Link>, <span key="k" className="mute">/{p.key === "home" ? "" : p.key}</span>,
          <span key="l" className="langs">{LOCALES.map((l) => <span key={l} className={mine.find((m) => m.locale === l)?.status ?? "missing"}>{l.toUpperCase()}</span>)}</span>,
          <span key="s"><span className={`tag ${p.status === "published" ? "good" : ""}`}>{a(p.status === "published" ? "Published" : "Draft")}</span>{p.status === "published" && JSON.stringify(p.draft) !== JSON.stringify(p.live) && <span className="warn small"> {a("Draft differs from the live page")}</span>}</span>, <span key="u" className="mute small">{when(p.updatedAt)}</span>] };
      })} />
    </>
  );
}
