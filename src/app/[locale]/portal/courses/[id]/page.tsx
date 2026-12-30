import { and, desc, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import { attendancePercent } from "@/lib/certificates";
import { getAnnouncements, getLessons, getMaterials, getModules, str } from "@/lib/content";
import { formatDate, t } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { hasAccess, myEnrollment, sessionsFor } from "@/lib/portal";
import { cleanHtml, safeUrl } from "@/lib/sanitize";

export default async function PortalCourse({ params }: P<"id">) {
  const locale = await localeOf(params);
  const user = await getUser();
  const m = user?.verified ? await myEnrollment(user.id, (await params).id) : null;
  if (!m) notFound();
  if (!hasAccess(m.e.status)) redirect(`/${locale}/portal`);
  const forMe = (x: { courseId: string; cohortId: string | null }) => x.courseId === m.c.id && (!x.cohortId || x.cohortId === m.e.cohortId);
  const [news, mods, lessons, mats, sessions, notes, pct] = await Promise.all([
    getAnnouncements(locale), getModules(locale), getLessons(locale), getMaterials(locale), sessionsFor(m.e.cohortId ? [m.e.cohortId] : []),
    db.select().from(s.progressNotes).where(and(eq(s.progressNotes.enrollmentId, m.e.id), eq(s.progressNotes.shared, true))).orderBy(desc(s.progressNotes.createdAt)), attendancePercent(m.e.id, m.e.cohortId),
  ]);
  const modules = mods.filter((x) => x.courseId === m.c.id);
  const materials = mats.filter(forMe);
  const announcements = news.filter(forMe).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const matList = (items: typeof materials) => <ul className="list">{items.map((x) => { const href = x.mediaId ? `/media/${x.mediaId}${x.downloadable ? "?download=1" : ""}` : safeUrl(x.url); return <li key={x.id}><div><strong>{str(x.t.title)}</strong>{str(x.t.description) && <p className="mute">{str(x.t.description)}</p>}</div>{href && <a className="btn ghost sm" href={href} target={x.mediaId && x.downloadable ? undefined : "_blank"} rel="noopener noreferrer">{t(locale, x.mediaId && x.downloadable ? "download" : "open")}</a>}</li>; })}</ul>;
  return (
    <div className="stack">
      <h1>{m.b.subject}</h1>
      <p className="meta">{m.cohort && <span>{m.cohort.name}</span>}{pct !== null && <span>{t(locale, "attended")}: {pct}%</span>}</p>
      {announcements.length > 0 && <section className="stack"><h2>{t(locale, "announcements")}</h2>{announcements.map((a) => <div className="note" key={a.id}><strong>{str(a.t.title)}</strong> <span className="mute small">{formatDate(a.createdAt, locale)}</span><p style={{ whiteSpace: "pre-line" }}>{str(a.t.body)}</p></div>)}</section>}
      {sessions.length > 0 && <section><h2>{t(locale, "schedule")}</h2><ul className="list">{sessions.map((x) => <li key={x.id}><div><strong>{x.title}</strong><br /><span className="mute">{formatDate(x.startsAt, locale, true)} · {x.durationMin} {t(locale, "minutes")}{x.location && ` · ${x.location}`}</span></div>{x.meetingUrl && <a className="link" href={x.meetingUrl} target="_blank" rel="noopener noreferrer">{t(locale, "join")}</a>}</li>)}</ul></section>}
      {modules.length > 0 && <section><h2 style={{ marginBottom: "1rem" }}>{t(locale, "lessons")}</h2>{modules.map((mod) => <div key={mod.id} style={{ marginBottom: "2rem" }}><h3 style={{ marginBottom: ".75rem" }}>{str(mod.t.title)}</h3>{lessons.filter((l) => l.moduleId === mod.id).map((l) => <details className="faq" key={l.id}><summary>{str(l.t.title)}</summary><div className="stack" style={{ paddingBottom: "1.5rem" }}><div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(str(l.t.content)) }} />{safeUrl(l.videoUrl) && <a className="btn sm" href={safeUrl(l.videoUrl)} target="_blank" rel="noopener noreferrer">{t(locale, "play")}</a>}{matList(materials.filter((x) => x.lessonId === l.id))}</div></details>)}</div>)}</section>}
      <section><h2>{t(locale, "materials")}</h2>{materials.length ? matList(materials.filter((x) => !x.lessonId)) : <p className="mute">{t(locale, "noMaterials")}</p>}</section>
      {notes.length > 0 && <section className="stack"><h2>{t(locale, "teacherNotes")}</h2>{notes.map((n) => <div className="note" key={n.id}><span className="mute small">{formatDate(n.createdAt, locale)}</span><p style={{ whiteSpace: "pre-line" }}>{n.body}</p></div>)}</section>}
    </div>
  );
}
