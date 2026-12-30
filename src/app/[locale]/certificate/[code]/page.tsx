import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db, schema as s } from "@/db";
import { formatDate, t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function CertificatePage({ params }: P<"code">) {
  const locale = await localeOf(params);
  const [c] = await db.select().from(s.certificates).where(eq(s.certificates.code, (await params).code.toUpperCase()));
  if (!c) notFound();
  return (
    <section className="section"><div className="wrap stack">
      <p className={`note${c.revokedAt ? " bad" : ""}`} data-testid="cert-state">{t(locale, c.revokedAt ? "certRevoked" : "certValid")}</p>
      <h1>{c.studentName}</h1><p className="lead">{c.courseTitle}</p>
      <dl className="dl" style={{ maxWidth: "32rem" }}><div><dt>{t(locale, "certificate")}</dt><dd>{c.code}</dd></div><div><dt>{t(locale, "issued")}</dt><dd>{formatDate(c.issuedAt, locale)}</dd></div></dl>
      {!c.revokedAt && <a className="btn" href={`/api/certificates/${c.code}`} download>{t(locale, "download")} PDF</a>}
    </div></section>
  );
}
