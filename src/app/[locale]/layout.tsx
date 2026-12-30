import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Consent, Header } from "@/components/site/chrome";
import { localHref, socialLinks } from "@/components/site/sections";
import { getUser } from "@/lib/auth";
import { getNav, str } from "@/lib/content";
import { siteUrl } from "@/lib/env";
import { fontVars } from "@/lib/fonts";
import { t } from "@/lib/i18n";
import { isStaff } from "@/lib/permissions";
import { getSettings } from "@/lib/settings";
import { isLocale } from "@/lib/types";
import "../globals.css";

export const dynamic = "force-dynamic";
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" }] };

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "hy";
  const s = await getSettings();
  const title = s.seo.title[locale] || "Gohar Abroyan";
  return {
    metadataBase: new URL(siteUrl()), title: { default: title, template: `%s | ${title}` }, description: s.seo.description[locale] || undefined,
    openGraph: { siteName: title, type: "website", locale, images: s.seo.ogImageId ? [`/media/${s.seo.ogImageId}`] : undefined },
    robots: s.seo.indexing ? undefined : { index: false, follow: false },
  };
}

export default async function Layout({ children, params }: Props) {
  const { locale: l } = await params;
  const locale = isLocale(l) ? l : "hy";
  const [s, nav, user] = await Promise.all([getSettings(), getNav(locale), getUser()]);
  const theme = s.site.defaultTheme;
  const items = (where: string) => nav.filter((n) => n.location === where).map((n) => ({ href: localHref(locale, n.href) ?? "/", label: str(n.t.title) }));
  const account = user ? (isStaff(user) ? { href: "/admin", label: "Admin" } : { href: `/${locale}/portal`, label: t(locale, "portal") }) : { href: `/${locale}/login`, label: t(locale, "login") };
  const social = socialLinks(s.social);
  const header = items("header");
  return (
    <html lang={locale} className={fontVars} data-theme={theme === "dark" ? "dark" : "light"} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(function(){var t;try{t=localStorage.getItem("theme")}catch(e){}if(t!=="dark"&&t!=="light")t=${JSON.stringify(theme)}==="system"?(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light"):${JSON.stringify(theme)};document.documentElement.dataset.theme=t})()` }} />
      </head>
      <body>
        <a className="skip" href="#main">{t(locale, "skip")}</a>
        <Header locale={locale} brand={s.brand.name} nav={header} account={account} />
        <main id="main">{children}</main>
        <footer className="foot"><div className="wrap">
          <div className="foot-grid">
            <div><Link className="logo" href={`/${locale}`} translate="no">{s.brand.name}</Link>{s.brand.taglinePublished && <p className="mute">{s.brand.tagline[locale]}</p>}</div>
            <div>{header.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}</div>
            <div>{social.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer" data-track="social">{n}</a>)}{s.contact.email && <a href={`mailto:${s.contact.email}`}>{s.contact.email}</a>}{s.contact.phone && <a href={`tel:${s.contact.phone.replace(/[^\d+]/g, "")}`}>{s.contact.phone}</a>}</div>
            <div><Link href={account.href}>{account.label}</Link><Link href={`/${locale}/book`}>{t(locale, "book")}</Link>{items("footer").map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}</div>
          </div>
          <p className="foot-end">© {new Date().getFullYear()} Gohar Abroyan</p>
        </div></footer>
        <Consent locale={locale} enabled={s.tracking.internal || Boolean(s.tracking.ga4Id || s.tracking.metaPixelId)} ga4={s.tracking.ga4Id} pixel={s.tracking.metaPixelId} />
      </body>
    </html>
  );
}
