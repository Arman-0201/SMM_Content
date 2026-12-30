import Link from "next/link";
import { getUser } from "@/lib/auth";
import { formatDate, t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { myCertificates } from "@/lib/portal";

export default async function Certificates({ params }: P) {
  const locale = await localeOf(params);
  const user = await getUser();
  const mine = user?.verified ? await myCertificates(user.id) : [];
  return (
    <div className="stack"><h1>{t(locale, "myCertificates")}</h1>{!mine.length && <p>{t(locale, "noCertificates")}</p>}
      <ul className="list">{mine.map(({ c }) => <li key={c.id}><div><strong>{c.courseTitle}</strong><br /><span className="mute">{c.revokedAt ? t(locale, "certRevoked") : formatDate(c.issuedAt, locale)}</span></div><Link className="btn ghost sm" href={`/${locale}/certificate/${c.code}`}>{t(locale, "open")}</Link></li>)}</ul></div>
  );
}
