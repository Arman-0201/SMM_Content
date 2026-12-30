import Link from "next/link";
import { getUser } from "@/lib/auth";
import { formatDate, t, tStatus, tType } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { hasAccess, myEnrollments, sessionsFor } from "@/lib/portal";

export default async function Portal({ params }: P) {
  const locale = await localeOf(params);
  const user = await getUser();
  if (!user) return null;
  const mine = user.verified ? await myEnrollments(user.id) : [];
  const open = mine.filter((m) => hasAccess(m.e.status));
  const now = new Date();
  const next = (await sessionsFor(open.flatMap((m) => m.e.cohortId ?? []))).filter((x) => x.startsAt.getTime() + x.durationMin * 60000 > now.getTime()).slice(0, 6);
  return (
    <div className="stack">
      <h1>{t(locale, "myCourses")}</h1>
      {!mine.length && <><p>{t(locale, "noCourses")}</p><Link className="btn" href={`/${locale}/education`}>{t(locale, "exploreCourses")}</Link></>}
      <ul className="grid">{mine.map(({ e, b, cohort, c }) => (
        <li key={e.id} className="box"><p className="mute small">{tType(locale, c.kind)}{cohort && ` · ${cohort.name}`}</p><h3>{b.subject}</h3><p><span className="badge">{tStatus(locale, b.status)}</span></p>
          <div className="actions">{hasAccess(e.status) ? <Link className="btn" href={`/${locale}/portal/courses/${e.id}`}>{t(locale, "open")}</Link> : <span className="mute small">{t(locale, "accessLater")}</span>}<Link className="link" href={`/${locale}/request/${b.publicToken}`}>{t(locale, "status")}</Link></div></li>))}</ul>
      {open.length > 0 && <><h2>{t(locale, "upcoming")}</h2>{!next.length && <p className="mute">{t(locale, "noUpcoming")}</p>}
        <ul className="list">{next.map((x) => <li key={x.id}><div><strong>{x.title}</strong><br /><span className="mute">{formatDate(x.startsAt, locale, true)}{x.location && ` · ${x.location}`}</span></div>{x.meetingUrl && <a className="btn sm" href={x.meetingUrl} target="_blank" rel="noopener noreferrer">{t(locale, "join")}</a>}</li>)}</ul></>}
    </div>
  );
}
