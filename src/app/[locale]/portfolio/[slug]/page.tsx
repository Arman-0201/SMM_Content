import Link from "next/link";
import { Portfolio } from "@/components/site/portfolio";
import { Asset, projectCards } from "@/components/site/sections";
import { getProjectCategories, getProjects, lines, mediaMap, str } from "@/lib/content";
import { formatDate, t } from "@/lib/i18n";
import { bySlug, docMeta, localeOf, type P } from "@/lib/page";
import { cleanHtml, safeUrl } from "@/lib/sanitize";

const load = async ({ params }: P<"slug">) => {
  const locale = await localeOf(params);
  const all = await getProjects(locale);
  return { locale, all, d: await bySlug(all, "projects", "portfolio", (await params).slug, locale) };
};
export const generateMetadata = async (p: P<"slug">) => { const { locale, d } = await load(p); return docMeta("projects", "portfolio", d, locale); };

export default async function ProjectPage(p: P<"slug">) {
  const { locale, d, all } = await load(p);
  const media = await mediaMap([d.coverId, d.videoId, ...d.gallery]);
  const category = (await getProjectCategories(locale)).find((c) => c.id === d.categoryId);
  const main = media[d.videoId ?? ""] ?? media[d.coverId ?? ""];
  const related = all.filter((x) => x.id !== d.id && (!d.categoryId || x.categoryId === d.categoryId)).slice(0, 3);
  const post = safeUrl(d.externalUrl);
  return (
    <>
      <section className="section"><div className="wrap">
        <Link className="link crumb" href={`/${locale}/portfolio`}>{t(locale, "back")}</Link>
        <div className={`split${main ? "" : " solo"}`}>
          <div className="stack">
            <p className="meta">{category && <span>{str(category.t.title)}</span>}{d.date && <span>{formatDate(d.date, locale)}</span>}</p>
            <h1>{str(d.t.title)}</h1><p className="lead">{str(d.t.summary)}</p>
            {lines(d.t.servicesProvided).length > 0 && <><p className="mute">{t(locale, "servicesProvided")}</p><ul className="ticks">{lines(d.t.servicesProvided).map((l) => <li key={l}>{l}</li>)}</ul></>}
            {post && <a className="btn ghost" href={post} target="_blank" rel="noopener noreferrer" data-track="project_external">{t(locale, "viewPost")}</a>}
          </div>
          <Asset m={main} locale={locale} className={d.isReel || d.videoId ? "frame reel" : "frame"} sizes="(max-width: 860px) 92vw, 560px" priority />
        </div>
      </div></section>
      {(str(d.t.description) || (d.resultsVerified && lines(d.t.results).length > 0)) && <section className="section"><div className="wrap stack">
        <div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(str(d.t.description)) }} />
        {d.resultsVerified && lines(d.t.results).length > 0 && <><h2>{t(locale, "results")}</h2><ul className="ticks lead">{lines(d.t.results).map((l) => <li key={l}>{l}</li>)}</ul></>}
      </div></section>}
      {d.gallery.some((g) => media[g]) && <section className="section"><div className="wrap"><ul className="grid">{d.gallery.map((g) => media[g] && <li key={g}><Asset m={media[g]} locale={locale} sizes="(max-width: 700px) 92vw, 440px" /></li>)}</ul></div></section>}
      {related.length > 0 && <section className="section"><div className="wrap"><div className="head"><h2>{t(locale, "related")}</h2></div><Portfolio locale={locale} items={await projectCards(locale, related)} /></div></section>}
    </>
  );
}
