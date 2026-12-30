import type { Metadata } from "next";
import Link from "next/link";
import { RequestForm } from "@/components/site/request-form";
import { getUser } from "@/lib/auth";
import { usesSlots } from "@/lib/booking-rules";
import { cohortOpen, DEFAULT_FORM, getCourses, getForm, getOpenCohorts, getPackages, getServices, str } from "@/lib/content";
import { priceLabel, t, tType } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { isStaff } from "@/lib/permissions";

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const locale = await localeOf(params);
  return { title: t(locale, "book"), alternates: { canonical: `/${locale}/book` } };
}

export default async function BookPage({ params, searchParams }: P) {
  const locale = await localeOf(params);
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? q[k] : undefined);
  const [services, courses, packages, user] = await Promise.all([getServices(locale), getCourses(locale), getPackages(locale), getUser()]);
  // `type` lets CMS links point at a kind of booking without knowing any slug.
  const service = one("service") ? services.find((s) => s.slug === one("service")) : one("type") ? services.find((s) => s.bookingType === one("type")) : undefined;
  const course = courses.find((c) => c.slug === one("course") && c.enrollmentOpen);
  const pack = packages.find((p) => p.id === one("package") && p.serviceId === service?.id && p.available);
  const item = course ?? service;

  if (!item) {
    const row = (href: string, title: string, note: string, side: string | null) => <li key={href}><Link className="row" href={href}><h3>{title}</h3><p>{note}</p><p className="side">{side}</p></Link></li>;
    const openCourses = courses.filter((c) => c.enrollmentOpen);
    return (
      <section className="section"><div className="wrap">
        <div className="head"><div><h1>{t(locale, "bookTitle")}</h1><p className="lead">{t(locale, "bookNote")}</p></div></div>
        <h2 style={{ marginBottom: "1.5rem" }}>{t(locale, "servicesGroup")}</h2>
        <ul className="rows">{services.map((s) => row(`/${locale}/book?service=${s.slug}`, str(s.t.title), str(s.t.summary), priceLabel(locale, s)))}</ul>
        {openCourses.length > 0 && <><h2 style={{ marginBlock: "3.5rem 1.5rem" }}>{t(locale, "educationGroup")}</h2><ul className="rows">{openCourses.map((c) => row(`/${locale}/book?course=${c.slug}`, str(c.t.title), tType(locale, c.kind), priceLabel(locale, c)))}</ul></>}
      </div></section>
    );
  }

  const type = course ? course.kind : service!.bookingType;
  const form = await getForm(pack?.formId ?? item.formId ?? DEFAULT_FORM[type]);
  const cohorts = course ? (await getOpenCohorts()).filter((c) => c.courseId === course.id).map((c) => ({ id: c.id, name: c.name, startsAt: c.startsAt, location: c.location, seatsLeft: c.seatsLeft, open: cohortOpen(c) })) : [];
  const price = priceLabel(locale, pack ?? item);
  const choices = service ? packages.filter((p) => p.serviceId === service.id && p.available) : [];
  return (
    <section className="section"><div className="wrap">
      <Link className="link crumb" href={`/${locale}/book`}>{t(locale, "back")}</Link>
      <div className="head"><div><h1>{str(item.t.title)}</h1>{pack && <p className="lead"><strong>{str(pack.t.title)}</strong></p>}<p className="lead">{t(locale, "bookNote")}</p>{price && <p className="price" style={{ marginTop: "1rem" }}>{price}</p>}</div></div>
      {choices.length > 0 && <nav className="filters" aria-label={t(locale, "packages")}>{choices.map((p) => <Link key={p.id} className="chip" scroll={false} aria-current={p.id === pack?.id ? "true" : undefined} href={`/${locale}/book?service=${service!.slug}&package=${p.id}`}>{str(p.t.title)}</Link>)}</nav>}
      <RequestForm key={`${item.id}${pack?.id}`} locale={locale} mode="booking" fields={form?.fields ?? []} slots={usesSlots(type)} cohorts={cohorts}
        target={course ? { courseId: course.id } : { serviceId: service!.id, packageId: pack?.id }} user={user && !isStaff(user) ? { name: user.name, email: user.email, phone: user.phone } : null} />
    </div></section>
  );
}
