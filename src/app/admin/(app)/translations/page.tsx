import Link from "next/link";
import { Filters, Table, Top } from "@/components/admin/bits";
import { adminPage, query, type Search } from "@/lib/admin";
import { coverage } from "@/lib/coverage";
import { LOCALES, LOCALE_NAMES } from "@/lib/types";

export default async function Translations({ searchParams }: Search) {
  const { a, lang } = await adminPage("content.read");
  const { one } = await query(searchParams);
  const all = await coverage();
  const l = one("lang"), st = one("status");
  const rows = all.filter((r) => (l ? [l] : LOCALES).some((x) => (st ? r.langs[x] === st : r.langs[x] !== "published")));
  const names: [string, string][] = [["missing", a("Missing")], ["draft", a("Draft")], ["review", a("Needs review")], ["published", a("Published")]];
  return (
    <>
      <Top title={a("Languages and translations")} />
      <div className="kpis" style={{ marginBottom: "1rem" }}>{LOCALES.map((x) => <Link key={x} href={`/admin/translations?lang=${x}`}><strong>{all.filter((r) => r.langs[x] === "published").length} / {all.length}</strong>{LOCALE_NAMES[x]}</Link>)}</div>
      <Filters lang={lang} selects={[{ name: "lang", label: "Language", value: l, options: LOCALES.map((x) => [x, LOCALE_NAMES[x]]) }, { name: "status", label: "Status", value: st, options: names }]} />
      {rows.length ? <Table lang={lang} head={["Title", "Type", "Languages"]} rows={rows.map((r) => ({ key: `${r.entity}${r.id}`, cells: [<Link key="t" className="title" href={r.href}>{r.title}</Link>, a(r.label), <span key="l" className="langs">{LOCALES.map((x) => <span key={x} className={r.langs[x]}>{x.toUpperCase()}</span>)}</span>] }))} /> : <p className="note">{a("Everything is translated.")}</p>}
    </>
  );
}
