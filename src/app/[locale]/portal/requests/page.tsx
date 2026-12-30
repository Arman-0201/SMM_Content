import Link from "next/link";
import { getUser } from "@/lib/auth";
import { formatDate, t, tStatus } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { myRequests } from "@/lib/portal";

export default async function Requests({ params }: P) {
  const locale = await localeOf(params);
  const user = await getUser();
  const mine = user?.verified ? await myRequests(user.id) : [];
  return (
    <div className="stack"><h1>{t(locale, "myRequests")}</h1>{!mine.length && <p>{t(locale, "nothingFound")}</p>}
      <ul className="list">{mine.map(({ b }) => <li key={b.id}><div><strong>{b.subject}</strong><br /><span className="mute">{b.reference} · {formatDate(b.createdAt, locale)}</span></div><span className="badge">{tStatus(locale, b.status)}</span><Link className="link" href={`/${locale}/request/${b.publicToken}`}>{t(locale, "open")}</Link></li>)}</ul></div>
  );
}
