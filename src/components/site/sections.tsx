import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import * as C from "@/lib/content";
import { lines, mediaMap, str, type LivePage, type MediaInfo } from "@/lib/content";
import { formatDate, priceLabel, t, tType, type MsgKey } from "@/lib/i18n";
import { cleanHtml, readingMinutes, safeUrl } from "@/lib/sanitize";
import { getSettings, type Settings } from "@/lib/settings";
import { EDUCATION_TYPES, type Locale, type PageSection, type SectionText } from "@/lib/types";
import { ArticleGrid, CourseGrid, type ArticleCard, type CourseCard } from "./lists";
import { Portfolio, type ProjectCard } from "./portfolio";
import { RequestForm } from "./request-form";

/** Internal paths are stored without a language and get the visitor's one here. */
export const localHref = (locale: Locale, href: string | null | undefined) => {
  const h = safeUrl(href);
  return !h ? null : h.startsWith("/") && !h.startsWith("/media/") ? `/${locale}${h === "/" ? "" : h}` : h;
};
export function Go({ locale, href, className, children, track }: { locale: Locale; href?: string | null; className?: string; children: ReactNode; track?: string }) {
  const h = localHref(locale, href);
  if (!h) return null;
  return /^https?:/.test(h) ? <a className={className} href={h} target="_blank" rel="noopener noreferrer" data-track={track}>{children}</a> : <Link className={className} href={h} data-track={track}>{children}</Link>;
}
const altOf = (m: MediaInfo | undefined, locale: Locale) => m?.alt[locale] ?? "";

export function Asset({ m, locale, sizes, className = "frame", priority }: { m: MediaInfo | undefined; locale: Locale; sizes: string; className?: string; priority?: boolean }) {
  if (!m) return null;
  return (
    <div className={className}>
      {m.mime.startsWith("video/") ? <video src={`/media/${m.id}`} controls playsInline preload="metadata" aria-label={altOf(m, locale) || undefined} /> : <Image src={`/media/${m.id}`} alt={altOf(m, locale)} fill sizes={sizes} preload={priority} />}
    </div>
  );
}

export async function projectCards(locale: Locale, items: Awaited<ReturnType<typeof C.getProjects>>): Promise<ProjectCard[]> {
  const cats = await C.getProjectCategories(locale);
  const media = await mediaMap(items.flatMap((p) => [p.coverId, p.videoId]));
  return items.map((p) => ({
    id: p.id, href: `/${locale}/portfolio/${p.slug}`, title: str(p.t.title), summary: str(p.t.summary), categoryId: p.categoryId,
    category: str(cats.find((c) => c.id === p.categoryId)?.t.title) || null, reel: p.isReel, externalUrl: safeUrl(p.externalUrl) ?? null,
    cover: p.coverId && media[p.coverId] ? { id: p.coverId, alt: altOf(media[p.coverId], locale) } : null, video: p.videoId && media[p.videoId] ? p.videoId : null,
  }));
}
export async function articleCards(locale: Locale, items: Awaited<ReturnType<typeof C.getArticles>>): Promise<ArticleCard[]> {
  const cats = await C.getArticleCategories(locale);
  const media = await mediaMap(items.map((a) => a.coverId));
  return items.map((a) => ({
    id: a.id, href: `/${locale}/blog/${a.slug}`, title: str(a.t.title), excerpt: str(a.t.excerpt), date: formatDate(a.publishAt ?? a.createdAt, locale), minutes: readingMinutes(str(a.t.content)),
    categoryId: a.categoryId, category: str(cats.find((c) => c.id === a.categoryId)?.t.title) || null, cover: a.coverId && media[a.coverId] ? { id: a.coverId, alt: altOf(media[a.coverId], locale) } : null,
  }));
}
export async function courseCards(locale: Locale, items: Awaited<ReturnType<typeof C.getCourses>>): Promise<CourseCard[]> {
  const media = await mediaMap(items.map((c) => c.coverId));
  return items.map((c) => ({ id: c.id, href: `/${locale}/education/${c.slug}`, kind: c.kind, title: str(c.t.title), summary: str(c.t.summary), meta: t(locale, c.delivery as MsgKey), price: priceLabel(locale, c), cover: c.coverId && media[c.coverId] ? { id: c.coverId, alt: altOf(media[c.coverId], locale) } : null }));
}

type Ctx = { s: PageSection; x: SectionText; locale: Locale; first: boolean; home: boolean; settings: Settings };

function Head({ c, link }: { c: Ctx; link?: { href: string; label: string } }) {
  const H = c.first ? "h1" : "h2";
  if (!c.x.heading && !c.x.body && !link) return null;
  return (
    <div className="head">
      <div>{c.x.eyebrow && <p className="mute">{c.x.eyebrow}</p>}{c.x.heading && <H>{c.x.heading}</H>}{c.x.body && <p className="lead">{c.x.body}</p>}</div>
      {link && <Go locale={c.locale} href={link.href} className="link">{link.label}</Go>}
    </div>
  );
}
const Ctas = ({ c }: { c: Ctx }) => (c.x.ctaLabel || c.x.cta2Label) ? (
  <div className="actions">
    {c.x.ctaLabel && <Go locale={c.locale} href={c.s.ctaHref} className="btn" track={`cta_${c.s.type}`}>{c.x.ctaLabel}</Go>}
    {c.x.cta2Label && <Go locale={c.locale} href={c.s.cta2Href} className="btn ghost" track={`cta_${c.s.type}`}>{c.x.cta2Label}</Go>}
  </div>
) : null;

export const socialLinks = (s: Settings["social"]) => ([["Instagram", s.instagram], ["Instagram Reels", s.instagramReels], ["TikTok", s.tiktok], ["Facebook", s.facebook], ["LinkedIn", s.linkedin], ["Telegram", s.telegram]] as const).filter((x) => x[1]);

/** Renders one section, or null when a home section has nothing real to show yet. */
async function render(c: Ctx): Promise<ReactNode> {
  const { s, x, locale, first, home, settings } = c;
  const limit = s.limit ?? 50;
  const media = await mediaMap(s.media ?? []);
  const wrap = (body: ReactNode, o: { invert?: boolean; id?: string } = {}) => <section className={`section${o.invert ? " invert" : ""}`} id={o.id}><div className="wrap">{body}</div></section>;
  const list = async <T extends { featured?: boolean }>(p: Promise<T[]>) => { const all = await p; const f = all.filter((i) => i.featured); return (s.featuredOnly && f.length ? f : all).slice(0, limit); };
  /** Dedicated pages say that a list is empty; the home page simply leaves the section out. */
  const emptyList = (k: MsgKey = "empty") => (home ? null : first || k !== "empty" ? wrap(<><Head c={c} /><p>{t(locale, k)}</p>{k !== "empty" && <p className="actions" style={{ marginTop: "1.5rem" }}><Go locale={locale} href="/contact" className="btn">{t(locale, "writeUs")}</Go></p>}</>) : null);

  switch (s.type) {
    case "hero": {
      const photo = media[s.media?.[0] ?? ""] ?? (await mediaMap([settings.brand.portraitId]))[settings.brand.portraitId];
      const tagline = settings.brand.taglinePublished ? settings.brand.tagline[locale] : "";
      const social = socialLinks(settings.social);
      return (
        <section className={`hero${photo ? " has-photo" : ""}`}><div className="wrap">
          <p className="hero-name" translate="no" style={{ "--n": settings.brand.name.length } as React.CSSProperties}>{settings.brand.name}</p>
          <div className="hero-grid">
            <div className="hero-text">
              {tagline && <p className="lead">{tagline}</p>}
              {x.heading && (first ? <h1>{x.heading}</h1> : <h2>{x.heading}</h2>)}{x.body && <p className="lead">{x.body}</p>}<Ctas c={c} />
              {social.length > 0 && <div className="hero-socials">{social.map(([n, u]) => <a key={n} className="link" href={u} target="_blank" rel="noopener noreferrer" data-track="social">{n}</a>)}</div>}
            </div>
            {photo && <Asset m={photo} locale={locale} sizes="(max-width: 860px) 92vw, 416px" priority />}
          </div>
        </div></section>
      );
    }
    case "text_image": {
      const m = media[s.media?.[0] ?? ""];
      return wrap(<div className={`split${m ? "" : " solo"}`}><div className="stack">{x.eyebrow && <p className="mute">{x.eyebrow}</p>}{x.heading && (first ? <h1>{x.heading}</h1> : <h2>{x.heading}</h2>)}{x.body && <p className="lead">{x.body}</p>}{x.html && <div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(x.html) }} />}<Ctas c={c} /></div>{m && <Asset m={m} locale={locale} sizes="(max-width: 860px) 92vw, 560px" priority={first} />}</div>);
    }
    case "rich_text": return x.html || x.heading ? wrap(<><Head c={c} />{x.html && <div className="prose" dangerouslySetInnerHTML={{ __html: cleanHtml(x.html) }} />}</>) : null;
    case "gallery": case "video": {
      const items = (s.media ?? []).map((i) => media[i]).filter(Boolean);
      return items.length ? wrap(<><Head c={c} /><ul className={s.type === "video" ? "grid reels" : "grid"}>{items.map((m) => <li key={m.id}><Asset m={m} locale={locale} className={s.type === "video" ? "frame reel" : "frame"} sizes="(max-width: 700px) 92vw, 440px" /></li>)}</ul></>) : null;
    }
    case "services": {
      const all = (await C.getServices(locale)).slice(0, limit);
      if (!all.length) return emptyList();
      const cats = s.layout === "detailed" ? await C.getServiceCategories(locale) : [];
      const groups = cats.length ? [...cats.map((g) => ({ title: str(g.t.title), items: all.filter((i) => i.categoryId === g.id) })), { title: "", items: all.filter((i) => !cats.some((g) => g.id === i.categoryId)) }].filter((g) => g.items.length) : [{ title: "", items: all }];
      return wrap(<><Head c={c} link={home ? { href: "/services", label: t(locale, "viewAll") } : undefined} />{groups.map((g) => <Fragment key={g.title}>{g.title && <h2 style={{ marginBlock: "2rem 1rem" }}>{g.title}</h2>}<ul className="rows">{g.items.map((i) => <li key={i.id}><Link className="row" href={`/${locale}/services/${i.slug}`}><h3>{str(i.t.title)}</h3><p>{str(i.t.summary)}</p><p className="side">{priceLabel(locale, i)}</p></Link></li>)}</ul></Fragment>)}</>);
    }
    case "packages": {
      const services = await C.getServices(locale);
      const all = (await C.getPackages(locale)).filter((p) => services.some((v) => v.id === p.serviceId && (home || v.bookingType === "partnership_consultation"))).slice(0, limit);
      return all.length ? wrap(<><Head c={c} /><PackageGrid locale={locale} items={all} services={services} /></>) : null;
    }
    case "portfolio": {
      const all = await list(C.getProjects(locale));
      if (!all.length) return emptyList();
      return wrap(<><Head c={c} link={home ? { href: "/portfolio", label: t(locale, "viewAll") } : undefined} /><Portfolio locale={locale} items={await projectCards(locale, all)} categories={s.layout === "filter" ? (await C.getProjectCategories(locale)).map((k) => ({ id: k.id, title: str(k.t.title) })) : []} layout={s.layout === "filter" || s.layout === "masonry" ? "masonry" : "grid"} /></>);
    }
    case "reels": {
      const all = (await C.getProjects(locale)).filter((p) => p.isReel).slice(0, limit);
      return all.length ? wrap(<><Head c={c} /><Portfolio locale={locale} items={await projectCards(locale, all)} layout="reels" /></>, { invert: true }) : null;
    }
    case "courses": {
      const all = await list(C.getCourses(locale));
      if (!all.length) return emptyList("emptyCourses");
      return wrap(<><Head c={c} /><CourseGrid locale={locale} items={await courseCards(locale, all)} filter={s.layout === "filter"} /></>);
    }
    case "formats": return wrap(<><Head c={c} /><ul className="rows">{EDUCATION_TYPES.map((k) => <li key={k}><div className="row"><h3>{tType(locale, k)}</h3><p>{t(locale, FORMAT_NOTE[k])}</p><span /></div></li>)}</ul>{x.ctaLabel && <div style={{ marginTop: "2rem" }}><Ctas c={c} /></div>}</>);
    case "experience": {
      const all = await C.getExperiences(locale);
      const year = (d: Date | null) => (d ? String(d.getUTCFullYear()) : "");
      return all.length ? wrap(<><Head c={c} /><ol className="timeline">{all.map((e) => <li key={e.id}><p className="mute">{[year(e.startDate), e.endDate ? year(e.endDate) : e.startDate ? t(locale, "present") : ""].filter(Boolean).join(" – ")}</p><div><h3>{str(e.t.title)}</h3>{str(e.t.place) && <p>{str(e.t.place)}</p>}<p className="mute">{str(e.t.description)}</p></div></li>)}</ol></>) : null;
    }
    case "achievements": {
      const all = (await C.getAchievements(locale)).slice(0, limit);
      const pics = await mediaMap(all.map((a) => a.imageId));
      return all.length ? wrap(<><Head c={c} /><ul className="grid">{all.map((a) => <li key={a.id}><Asset m={pics[a.imageId ?? ""]} locale={locale} sizes="(max-width: 700px) 92vw, 440px" /><h3 style={{ marginTop: "1rem" }}>{str(a.t.title)}</h3>{a.date && <p className="mute small">{formatDate(a.date, locale)}</p>}<p>{str(a.t.description)}</p></li>)}</ul></>) : null;
    }
    case "testimonials": {
      const all = (await list(C.getTestimonials(locale))).filter((q) => s.layout !== "students" || q.education);
      const pics = await mediaMap(all.map((a) => a.photoId));
      return all.length ? wrap(<><Head c={c} /><ul className="grid">{all.map((q) => <li key={q.id} className="box"><blockquote className="quote">{str(q.t.text)}</blockquote>{q.rating && <p aria-label={`${q.rating}/5`}>{"★".repeat(q.rating)}</p>}<div className="who"><Asset m={pics[q.photoId ?? ""]} locale={locale} sizes="48px" /><div><strong>{str(q.t.title)}</strong>{str(q.t.role) && <p className="mute small">{str(q.t.role)}</p>}</div></div></li>)}</ul></>) : null;
    }
    case "statistics": {
      const all = (await C.getStatistics(locale)).slice(0, limit);
      return all.length ? wrap(<><Head c={c} /><ul className="stats">{all.map((n) => <li key={n.id}><strong>{n.value}</strong>{str(n.t.title)}</li>)}</ul></>) : null;
    }
    case "faq": {
      const all = await C.getFaqs(locale);
      const f = all.filter((q) => q.featured);
      const shown = (home && f.length ? f : all).slice(0, limit);
      return shown.length ? wrap(<><Head c={c} />{shown.map((q) => <details className="faq" key={q.id}><summary>{str(q.t.title)}</summary><p>{str(q.t.answer)}</p></details>)}</>) : null;
    }
    case "blog": {
      const all = await list(C.getArticles(locale));
      if (!all.length) return emptyList();
      return wrap(<><Head c={c} link={home ? { href: "/blog", label: t(locale, "viewAll") } : undefined} /><ArticleGrid locale={locale} items={await articleCards(locale, all)} categories={s.layout === "filter" ? (await C.getArticleCategories(locale)).map((k) => ({ id: k.id, title: str(k.t.title) })) : []} /></>);
    }
    case "cta": return wrap(<div className="stack">{x.heading && (first ? <h1>{x.heading}</h1> : <h2>{x.heading}</h2>)}{x.body && <p className="lead">{x.body}</p>}<Ctas c={c} /></div>, { invert: s.layout === "inverted" });
    case "contact_form": case "brief_form": {
      const kind = s.type === "brief_form" ? "brief" : "contact";
      const form = await C.getForm(kind);
      const k = settings.contact;
      const body = form && <RequestForm locale={locale} mode={kind} fields={form.fields} />;
      if (kind === "brief") return wrap(<><Head c={c} />{body}</>, { id: "brief" });
      return wrap(<><Head c={c} /><div className="split side">{body}<aside className="stack">
        {k.email && <p><span className="mute">{t(locale, "email")}</span><br /><a href={`mailto:${k.email}`}>{k.email}</a></p>}
        {k.phone && <p><span className="mute">{t(locale, "phone")}</span><br /><a href={`tel:${k.phone.replace(/[^\d+]/g, "")}`}>{k.phone}</a></p>}
        {k.location[locale] && <p>{k.location[locale]}</p>}
        {socialLinks(settings.social).map(([n, u]) => <p key={n}><a className="link" href={u} target="_blank" rel="noopener noreferrer">{n}</a></p>)}
        <Ctas c={c} />
      </aside></div></>);
    }
  }
}
const FORMAT_NOTE: Record<string, MsgKey> = { individual_lesson: "fmt.individual", group_course: "fmt.group", mentorship: "fmt.mentor", workshop: "fmt.workshop" };

export function PackageGrid({ locale, items, services }: { locale: Locale; items: Awaited<ReturnType<typeof C.getPackages>>; services: Awaited<ReturnType<typeof C.getServices>> }) {
  return (
    <ul className="grid">{items.map((p) => (
      <li key={p.id} className={`box${p.featured ? " on" : ""}`}>
        <h3>{str(p.t.title)}</h3><p>{str(p.t.summary)}</p>
        {lines(p.t.includes).length > 0 && <ul className="ticks">{lines(p.t.includes).map((l) => <li key={l}>{l}</li>)}</ul>}
        {lines(p.t.addons).length > 0 && <div><p className="mute small">{t(locale, "addons")}</p><ul className="ticks">{lines(p.t.addons).map((l) => <li key={l}>{l}</li>)}</ul></div>}
        {priceLabel(locale, p) && <p className="price">{priceLabel(locale, p)}</p>}
        <div className="actions">{p.available ? <Link className="btn" data-track="package_choose" href={`/${locale}/book?service=${services.find((v) => v.id === p.serviceId)?.slug}&package=${p.id}`}>{t(locale, "choose")}</Link> : <span className="mute">{t(locale, "unavailable")}</span>}</div>
      </li>))}</ul>
  );
}

export async function Sections({ sections, locale, pageKey, title }: { sections: LivePage["sections"]; locale: Locale; pageKey: string; title: string }) {
  const settings = await getSettings();
  const on = sections.filter((s) => s.enabled);
  const out = await Promise.all(on.map(async (s, i) => ({ id: s.id, node: await render({ s, x: s.text[locale] ?? {}, locale, first: i === 0, home: pageKey === "home", settings }) })));
  // The first section carries the h1; when it has no heading or shows nothing, the page title does.
  const titled = Boolean(out[0]?.node && on[0].text[locale]?.heading);
  return <>{!titled && <div className="wrap" style={{ paddingTop: "var(--section)" }}><h1>{title}</h1></div>}{out.map((o) => <Fragment key={o.id}>{o.node}</Fragment>)}</>;
}
