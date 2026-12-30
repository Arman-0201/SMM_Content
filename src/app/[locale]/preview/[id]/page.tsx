import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sections } from "@/components/site/sections";
import { db, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import { isUuid } from "@/lib/docs";
import { localeOf, type P } from "@/lib/page";
import { can } from "@/lib/permissions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Staff-only view of a page's unpublished draft inside the real site layout. */
export default async function Preview({ params }: P<"id">) {
  const locale = await localeOf(params);
  const { id } = await params;
  if (!can(await getUser(), "content.read") || !isUuid(id)) notFound();
  const [p] = await db.select().from(s.pages).where(eq(s.pages.id, id));
  if (!p) notFound();
  const [tr] = await db.select({ data: s.translations.data }).from(s.translations).where(and(eq(s.translations.entity, "pages"), eq(s.translations.entityId, id), eq(s.translations.locale, locale)));
  return <Sections sections={p.draft} locale={locale} pageKey={p.key} title={String(tr?.data.title ?? p.key)} />;
}
