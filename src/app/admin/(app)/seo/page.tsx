import Link from "next/link";
import { Table } from "@/components/admin/bits";
import { SettingsPage } from "@/components/admin/settings-page";
import { adminPage } from "@/lib/admin";
import { coverage } from "@/lib/coverage";

export default async function Seo() {
  const { a, lang } = await adminPage("seo.read");
  const rows = (await coverage()).filter((r) => r.status === "published" && r.seo.length);
  return (
    <div className="stack">
      <SettingsPage title="SEO" groups={["seo"]} />
      <p><a href="/sitemap.xml" target="_blank">sitemap.xml</a> · <a href="/robots.txt" target="_blank">robots.txt</a></p>
      <h2>{a("SEO texts missing")}</h2>
      <Table lang={lang} head={["Title", "Type", "Languages"]} rows={rows.map((r) => ({ key: r.id, cells: [<Link key="t" className="title" href={r.href}>{r.title}</Link>, a(r.label), r.seo.map((l) => l.toUpperCase()).join(", ")] }))} />
    </div>
  );
}
