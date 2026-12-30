import Link from "next/link";
import { Asset, PackageGrid } from "@/components/site/sections";
import { getPackages, getServices, lines, mediaMap, str } from "@/lib/content";
import { priceLabel, t } from "@/lib/i18n";
import { bySlug, docMeta, localeOf, type P } from "@/lib/page";
import { cleanHtml } from "@/lib/sanitize";

const load = async ({ params }: P<"slug">) => {
  const locale = await localeOf(params);
  const all = await getServices(locale);
  return { locale, all, d: await bySlug(all, "services", "services", (await params).slug, locale) };
};
export const generateMetadata = async (p: P<"slug">) => { const { locale, d } = await load(p); return docMeta("services", "services", d, locale); };

export default async function ServicePage(p: P<"slug">) {
  const { locale, d, all } = await load(p);
  const packs = (await getPackages(locale)).filter((x) => x.serviceId === d.id);
  const media = await mediaMap([d.coverId]);
  const price = priceLabel(locale, d);
  const book = `/${locale}/book?service=${d.slug}`;
  return (
    <>
      <section className="section"><div className="wrap">
        <Link className="link crumb" href={`/${locale}/services`}>{t(locale, "back")}</Link>
        <div className={`split${d.coverId && media[d.coverId] ? "" : " solo"}`}>
          <div className="stack"><h1>{str(d.t.title)}</h1><p className="lead">{str(d.t.summary)}</p>{price && <p className="price">{price}</p>}<div className="actions"><Link className="btn" href={book} data-track="cta_service">{t(locale, "book")}</Link></div></div>
          <Asset m={media[d.coverId ?? ""]} locale={locale} sizes="(max-width: 860px) 92vw, 560px" priority />
        </div>
      </div></section>
      {(str(d.t.description) || lines(d.t.includes).length > 0) && <section className="section"><div className="wrap stack">
        {str(d.t.description) && <div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(str(d.t.description)) }} />}
        {lines(d.t.includes).length > 0 && <><h2>{t(locale, "includes")}</h2><ul className="ticks lead">{lines(d.t.includes).map((l) => <li key={l}>{l}</li>)}</ul></>}
      </div></section>}
      {packs.length > 0 && <section className="section"><div className="wrap"><div className="head"><h2>{t(locale, "packages")}</h2></div><PackageGrid locale={locale} items={packs} services={all} /></div></section>}
    </>
  );
}
