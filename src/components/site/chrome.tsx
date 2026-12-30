"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useSyncExternalStore } from "react";
import { t } from "@/lib/i18n";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/types";

type NavItem = { href: string; label: string };

const subscribe = (cb: () => void) => { window.addEventListener("ga-store", cb); return () => window.removeEventListener("ga-store", cb); };
/** localStorage can throw (private mode, blocked storage). */
export const readStore = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
export const writeStore = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* the choice lasts for this page only */ } window.dispatchEvent(new Event("ga-store")); };

export function ThemeToggle({ label }: { label: string }) {
  return (
    <button className="icon" type="button" aria-label={label} title={label} onClick={() => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      writeStore("theme", next);
    }}>
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="M10 2a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
    </button>
  );
}

const SHORT = { hy: "ՀՅ", ru: "RU", en: "EN" };
function LangLinks({ locale }: { locale: Locale }) {
  const path = usePathname();
  const query = useSearchParams().toString();
  return (
    <div className="langs" role="group" aria-label={t(locale, "language")}>
      {LOCALES.map((l) => (
        <a key={l} href={`${path.replace(/^\/[a-z]{2}(?=\/|$)/, `/${l}`)}${query ? `?${query}` : ""}`} hrefLang={l} lang={l} aria-label={`${SHORT[l]} ${LOCALE_NAMES[l]}`} aria-current={l === locale ? "true" : undefined}>
          {SHORT[l]}
        </a>
      ))}
    </div>
  );
}
const Langs = ({ locale }: { locale: Locale }) => <Suspense fallback={<div className="langs" />}><LangLinks locale={locale} /></Suspense>;

export function Header({ locale, brand, nav, account }: { locale: Locale; brand: string; nav: NavItem[]; account: NavItem }) {
  const path = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const home = `/${locale}`;
  const current = (href: string) => (href === home ? path === home : path === href || path.startsWith(`${href}/`));
  useEffect(() => { drawer.current?.close(); }, [path]);
  const links = nav.map((n) => <Link key={n.href} href={n.href} aria-current={current(n.href) ? "page" : undefined}>{n.label}</Link>);
  return (
    <header className="top">
      <div className="wrap">
        <Link className="logo" href={home} translate="no">{brand}</Link>
        <nav className="nav" aria-label={t(locale, "menu")}>{links}</nav>
        <Langs locale={locale} />
        <ThemeToggle label={t(locale, "theme")} />
        <Link className="btn sm hide-m" href={`/${locale}/book`} data-track="cta_book">{t(locale, "book")}</Link>
        <button className="icon burger" type="button" aria-label={t(locale, "menu")} aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
          <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden><path d="M0 1h22M0 13h22" stroke="currentColor" strokeWidth="2" /></svg>
        </button>
      </div>
      <dialog className="drawer" ref={drawer} aria-label={t(locale, "menu")}>
        <div className="drawer-in">
          <div className="drawer-top">
            <span className="logo" translate="no">{brand}</span>
            <button className="icon" type="button" aria-label={t(locale, "close")} onClick={() => drawer.current?.close()}><Cross /></button>
          </div>
          <nav aria-label={t(locale, "menu")} onClick={() => drawer.current?.close()}>{links}</nav>
          <Langs locale={locale} />
          <div className="actions">
            <Link className="btn" href={`/${locale}/book`} data-track="cta_book">{t(locale, "book")}</Link>
            <Link className="btn ghost" href={account.href}>{account.label}</Link>
          </div>
        </div>
      </dialog>
    </header>
  );
}
export const Cross = () => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M2 2l14 14M16 2L2 16" stroke="currentColor" strokeWidth="2" /></svg>;

const track = (name: string, locale: string) => {
  if (readStore("consent") !== "yes") return;
  navigator.sendBeacon("/api/track", new Blob([JSON.stringify({ name, path: location.pathname, locale })], { type: "application/json" }));
  const w = window as unknown as { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void };
  w.gtag?.("event", name);
  w.fbq?.("trackCustom", name);
};
export const trackEvent = (name: string, locale: string) => track(name, locale);

/** Nothing is measured and no third-party script loads until the visitor accepts. */
export function Consent({ locale, enabled, ga4, pixel }: { locale: Locale; enabled: boolean; ga4: string; pixel: string }) {
  const choice = useSyncExternalStore(subscribe, () => readStore("consent") ?? "ask", () => "yes-ssr");
  const path = usePathname();
  useEffect(() => {
    if (choice !== "yes") return;
    if (ga4 && !document.getElementById("ga4")) {
      const s = Object.assign(document.createElement("script"), { id: "ga4", async: true, src: `https://www.googletagmanager.com/gtag/js?id=${ga4}` });
      const i = document.createElement("script");
      i.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga4}');`;
      document.head.append(i, s);
    }
    if (pixel && !document.getElementById("fbp")) {
      const s = Object.assign(document.createElement("script"), { id: "fbp" });
      s.textContent = `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`;
      document.head.append(s);
    }
  }, [choice, ga4, pixel]);
  useEffect(() => {
    if (/^\/\w\w\/education\/[^/]+/.test(path)) track("course_view", locale);
    if (/^\/\w\w\/portfolio\/[^/]+/.test(path)) track("project_view", locale);
  }, [path, locale]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => { const el = (e.target as Element).closest?.<HTMLElement>("[data-track]"); if (el) track(el.dataset.track!, locale); };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [locale]);
  if (!enabled || choice !== "ask") return null;
  return (
    <section className="consent" aria-label="Cookies">
      <p className="small">{t(locale, "cookieText")} <Link href={`/${locale}/cookies`}>{t(locale, "more")}</Link></p>
      <div className="actions">
        <button className="btn ghost sm" type="button" onClick={() => writeStore("consent", "no")}>{t(locale, "decline")}</button>
        <button className="btn sm" type="button" onClick={() => writeStore("consent", "yes")}>{t(locale, "accept")}</button>
      </div>
    </section>
  );
}
