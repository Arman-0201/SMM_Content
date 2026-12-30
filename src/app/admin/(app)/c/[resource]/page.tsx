import Link from "next/link";
import { notFound } from "next/navigation";
import { Filters, Pager, Table, Top } from "@/components/admin/bits";
import { RowActions } from "@/components/admin/panels";
import { adminPage, query, type Search } from "@/lib/admin";
import { listDocs } from "@/lib/docs";
import { RESOURCES } from "@/lib/resources";

const SIZE = 25;
export default async function List({ params, searchParams }: Search & { params: Promise<{ resource: string }> }) {
  const key = (await params).resource;
  const r = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : null;
  if (!r) notFound();
  const { a, lang, can, when } = await adminPage(`${r.module}.read`);
  const { one, page } = await query(searchParams);
  const q = one("q"), status = one("status");
  const { rows, total } = await listDocs(r, { q, status, page, size: SIZE });
  const write = can(`${r.module}.write`);
  const localized = r.fields.some((f) => f.t);
  const add = write && !r.noCreate && <Link className="btn solid" href={`/admin/c/${key}/new`}>{a("Add new")}</Link>;
  const label = { published: "Published", draft: "Draft", archived: "Archived" } as Record<string, string>;
  return (
    <>
      <Top title={a(r.label)}>{add}</Top>
      <Filters lang={lang} q={q} selects={[{ name: "status", label: "Status", value: status, options: Object.entries(label).map(([v, l]) => [v, a(l)]) }]} />
      <Table lang={lang} filtered={Boolean(q || status)} empty={add} head={[r.key === "availabilityRules" ? "Weekday" : "Title", ...(localized ? ["Languages"] : []), "Status", "Updated", ...(write ? ["Actions"] : [])]}
        rows={rows.map((d, i) => ({ key: d.id, cells: [
          <Link key="t" className="title" href={`/admin/c/${key}/${d.id}`}>{r.key === "availabilityRules" ? `${a(`d${d.row.weekday}`)} ${d.row.startTime}–${d.row.endTime}` : d.title}</Link>,
          ...(localized ? [<span key="l" className="langs">{Object.entries(d.langs).map(([l, st]) => <span key={l} className={st} title={a({ missing: "Missing", draft: "Draft", review: "Needs review", published: "Published" }[st]!)}>{l.toUpperCase()}</span>)}</span>] : []),
          <span key="s" className={`tag ${d.status === "published" ? "good" : ""}`}>{a(label[d.status])}</span>, <span key="u" className="mute small">{when(d.updatedAt)}</span>,
          ...(write ? [<RowActions key="a" resource={key} id={d.id} status={d.status} ids={rows.map((x) => x.id)} index={i} />] : []),
        ] }))} />
      <Pager lang={lang} page={page} total={total} size={SIZE} params={{ q, status }} path={`/admin/c/${key}`} />
    </>
  );
}
