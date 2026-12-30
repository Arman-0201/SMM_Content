import Link from "next/link";
import { Asset } from "@/components/site/sections";
import { cohortOpen, getCourses, getLessons, getModules, getOpenCohorts, lines, mediaMap, str } from "@/lib/content";
import { siteUrl } from "@/lib/env";
import { formatDate, priceLabel, t, tType, type MsgKey } from "@/lib/i18n";
import { bySlug, docMeta, localeOf, type P } from "@/lib/page";
import { cleanHtml } from "@/lib/sanitize";

const load = async ({ params }: P<"slug">) => {
  const locale = await localeOf(params);
  return { locale, d: await bySlug(await getCourses(locale), "courses", "education", (await params).slug, locale) };
};
export const generateMetadata = async (p: P<"slug">) => { const { locale, d } = await load(p); return docMeta("courses", "education", d, locale); };

export default async function CoursePage(p: P<"slug">) {
  const { locale, d } = await load(p);
  const [media, mods, lessons, cohorts] = await Promise.all([mediaMap([d.coverId, ...d.gallery]), getModules(locale), getLessons(locale), getOpenCohorts()]);
  const modules = mods.filter((m) => m.courseId === d.id);
  const groups = cohorts.filter((c) => c.courseId === d.id);
  const open = d.enrollmentOpen && (!groups.length || groups.some(cohortOpen));
  const price = priceLabel(locale, d);
  const lists = (["objectives", "audience", "requirements"] as const).filter((k) => lines(d.t[k]).length);
  const ld = { "@context": "https://schema.org", "@type": "Course", name: str(d.t.title), description: str(d.t.summary), inLanguage: locale, url: `${siteUrl()}/${locale}/education/${d.slug}`, provider: { "@type": "Person", name: "Gohar Abroyan" } };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <section className="section"><div className="wrap">
        <Link className="link crumb" href={`/${locale}/education`}>{t(locale, "back")}</Link>
        <div className="split side">
          <div className="stack">
            <p className="mute">{tType(locale, d.kind)}</p><h1>{str(d.t.title)}</h1><p className="lead">{str(d.t.summary)}</p>
            <Asset m={media[d.coverId ?? ""]} locale={locale} className="frame wide" sizes="(max-width: 860px) 92vw, 900px" priority />
            {str(d.t.description) && <div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(str(d.t.description)) }} />}
            {lists.map((k) => <div key={k} className="stack" style={{ marginTop: "2.5rem" }}><h2>{t(locale, k)}</h2><ul className="ticks">{lines(d.t[k]).map((l) => <li key={l}>{l}</li>)}</ul></div>)}
            {modules.length > 0 && <div style={{ marginTop: "2.5rem" }}><h2 style={{ marginBottom: "1.25rem" }}>{t(locale, "curriculum")}</h2>
              {modules.map((m) => { const ls = lessons.filter((l) => l.moduleId === m.id); return <details className="faq" key={m.id}><summary>{str(m.t.title)}</summary>{str(m.t.description) && <p>{str(m.t.description)}</p>}{ls.length > 0 && <ul className="ticks" style={{ paddingBottom: "1.5rem" }}>{ls.map((l) => <li key={l.id}>{str(l.t.title)}{l.durationMin ? <span className="mute"> · {l.durationMin} {t(locale, "minutes")}</span> : null}</li>)}</ul>}</details>; })}</div>}
          </div>
          <aside className="box">
            {price && <p className="price" style={{ fontSize: "1.3rem" }}>{price}</p>}
            <dl className="dl">
              <div><dt>{t(locale, "status")}</dt><dd>{t(locale, open ? "enrollOpen" : "enrollClosed")}</dd></div>
              <div><dt>{t(locale, "schedule")}</dt><dd>{t(locale, d.delivery as MsgKey)}{d.durationMin ? ` · ${d.durationMin} ${t(locale, "minutes")}` : ""}</dd></div>
              {d.deposit ? <div><dt>{t(locale, "deposit")}</dt><dd>{priceLabel(locale, { priceMode: "fixed", price: d.deposit, currency: d.currency })}</dd></div> : null}
              {d.certificateEligible && <div><dt>{t(locale, "certificate")}</dt><dd>{t(locale, "withCertificate")}</dd></div>}
            </dl>
            {str(d.t.schedule) && <p style={{ whiteSpace: "pre-line" }}>{str(d.t.schedule)}</p>}
            {groups.length > 0 && <ul className="list">{groups.map((c) => <li key={c.id}><div><strong>{c.name}</strong><br /><span className="mute small">{formatDate(c.startsAt, locale)}{c.enrollmentDeadline && ` · ${t(locale, "deadline")} ${formatDate(c.enrollmentDeadline, locale)}`}</span></div><span className="small">{cohortOpen(c) ? `${c.seatsLeft} ${t(locale, "seats")}` : t(locale, c.seatsLeft ? "enrollClosed" : "full")}</span></li>)}</ul>}
            {open ? <Link className="btn" href={`/${locale}/book?course=${d.slug}`} data-track="cta_enroll">{t(locale, "enroll")}</Link> : <Link className="btn ghost" href={`/${locale}/contact`}>{t(locale, "writeUs")}</Link>}
          </aside>
        </div>
      </div></section>
      {d.gallery.some((g) => media[g]) && <section className="section"><div className="wrap"><ul className="grid">{d.gallery.map((g) => media[g] && <li key={g}><Asset m={media[g]} locale={locale} sizes="(max-width: 700px) 92vw, 440px" /></li>)}</ul></div></section>}
    </>
  );
}
