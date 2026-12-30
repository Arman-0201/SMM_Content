import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sections } from "@/components/site/sections";
import { getAlternates, getPage } from "@/lib/content";
import { followRedirect, localeOf } from "@/lib/page";

type Props = { params: Promise<{ locale: string; path: string[] }> };
const load = async ({ params }: Props) => {
  const locale = await localeOf(params);
  const { path } = await params;
  return { locale, path, page: path.length === 1 && path[0] !== "home" ? await getPage(path[0], locale) : null };
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, page } = await load(props);
  if (!page) return {};
  const langs = Object.keys(await getAlternates("pages", page.id));
  return { title: page.seoTitle || page.title, ...(page.seoDescription ? { description: page.seoDescription } : {}), alternates: { canonical: `/${locale}/${page.key}`, languages: Object.fromEntries(langs.map((l) => [l, `/${l}/${page.key}`])) } };
}

export default async function CmsPage(props: Props) {
  const { locale, path, page } = await load(props);
  if (!page) { await followRedirect(`/${locale}/${path.join("/")}`); await followRedirect(`/${path.join("/")}`); notFound(); }
  return <Sections sections={page.sections} locale={locale} pageKey={page.key} title={page.title} />;
}
