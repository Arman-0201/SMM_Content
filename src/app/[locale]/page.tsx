import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sections } from "@/components/site/sections";
import { getPage } from "@/lib/content";
import { siteUrl } from "@/lib/env";
import { localeOf, type P } from "@/lib/page";
import { getSettings } from "@/lib/settings";
import { LOCALES } from "@/lib/types";

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const locale = await localeOf(params);
  const page = await getPage("home", locale);
  // A key set to undefined would erase the site-wide value from the layout, so empty ones are left out.
  return { ...(page?.seoTitle ? { title: { absolute: page.seoTitle } } : {}), ...(page?.seoDescription ? { description: page.seoDescription } : {}), alternates: { canonical: `/${locale}`, languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) } };
}

export default async function Home({ params }: P) {
  const locale = await localeOf(params);
  const [page, s] = await Promise.all([getPage("home", locale), getSettings()]);
  if (!page) notFound();
  const person = {
    "@context": "https://schema.org", "@type": "Person", name: "Gohar Abroyan", url: siteUrl(), jobTitle: "SMM Specialist, Reel Maker",
    sameAs: Object.values(s.social).filter(Boolean), ...(s.brand.portraitId ? { image: `${siteUrl()}/media/${s.brand.portraitId}` } : {}),
  };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }} /><Sections sections={page.sections} locale={locale} pageKey="home" title={page.title} /></>;
}
