import Link from "next/link";
import { ArticleGrid, Share } from "@/components/site/lists";
import { articleCards, Asset } from "@/components/site/sections";
import { getArticleCategories, getArticles, getArticleTagMap, getTags, mediaMap, str } from "@/lib/content";
import { siteUrl } from "@/lib/env";
import { formatDate, t } from "@/lib/i18n";
import { bySlug, docMeta, localeOf, type P } from "@/lib/page";
import { cleanHtml, readingMinutes } from "@/lib/sanitize";

const load = async ({ params }: P<"slug">) => {
  const locale = await localeOf(params);
  const all = await getArticles(locale);
  return { locale, all, d: await bySlug(all, "articles", "blog", (await params).slug, locale) };
};
export const generateMetadata = async (p: P<"slug">) => { const { locale, d } = await load(p); return docMeta("articles", "blog", d, locale); };

export default async function ArticlePage(p: P<"slug">) {
  const { locale, d, all } = await load(p);
  const [media, cats, tags, tagMap] = await Promise.all([mediaMap([d.coverId]), getArticleCategories(locale), getTags(locale), getArticleTagMap()]);
  const mine = tagMap[d.id] ?? [];
  const score = (a: typeof d) => (a.categoryId && a.categoryId === d.categoryId ? 2 : 0) + (tagMap[a.id] ?? []).filter((x) => mine.includes(x)).length;
  const related = all.filter((a) => a.id !== d.id).sort((a, b) => score(b) - score(a)).slice(0, 3);
  const category = cats.find((c) => c.id === d.categoryId);
  const html = cleanHtml(str(d.t.content));
  const date = d.publishAt ?? d.createdAt;
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: str(d.t.title), datePublished: date.toISOString(), dateModified: d.updatedAt.toISOString(), inLanguage: locale, author: { "@type": "Person", name: d.authorName } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <article className="section"><div className="wrap stack">
        <Link className="link" href={`/${locale}/blog`}>{t(locale, "back")}</Link>
        <h1 style={{ maxWidth: "60rem" }}>{str(d.t.title)}</h1>
        <p className="meta"><span>{d.authorName}</span><time dateTime={date.toISOString()}>{formatDate(date, locale)}</time><span>{readingMinutes(html)} {t(locale, "minRead")}</span>{category && <span>{str(category.t.title)}</span>}</p>
        <Asset m={media[d.coverId ?? ""]} locale={locale} className="frame wide" sizes="(max-width: 1440px) 92vw, 1320px" priority />
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
        {mine.length > 0 && <p className="mute">{tags.filter((x) => mine.includes(x.id)).map((x) => `#${str(x.t.title)}`).join("  ")}</p>}
        <Share locale={locale} url={`${siteUrl()}/${locale}/blog/${d.slug}`} title={str(d.t.title)} />
      </div></article>
      {related.length > 0 && <section className="section"><div className="wrap"><div className="head"><h2>{t(locale, "related")}</h2></div><ArticleGrid locale={locale} items={await articleCards(locale, related)} /></div></section>}
    </>
  );
}
