"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { t, tType } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export type CourseCard = { id: string; href: string; kind: string; title: string; summary: string; meta: string; price: string | null; cover: { id: string; alt: string } | null };
export function CourseGrid({ locale, items, filter }: { locale: Locale; items: CourseCard[]; filter: boolean }) {
  const [kind, setKind] = useState("");
  const kinds = [...new Set(items.map((i) => i.kind))];
  return (
    <>
      {filter && kinds.length > 1 && <div className="filters" role="group"><button type="button" className="chip" aria-pressed={!kind} onClick={() => setKind("")}>{t(locale, "all")}</button>{kinds.map((k) => <button type="button" className="chip" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{tType(locale, k)}</button>)}</div>}
      <ul className="grid">
        {items.filter((i) => !kind || i.kind === kind).map((c) => (
          <li key={c.id}><Link className="card" href={c.href}>
            {c.cover && <div className="frame"><Image src={`/media/${c.cover.id}`} alt={c.cover.alt} fill sizes="(max-width: 700px) 92vw, 440px" /></div>}
            <h3>{c.title}</h3><p className="mute small">{tType(locale, c.kind)}{c.meta && ` · ${c.meta}`}</p>{c.summary && <p>{c.summary}</p>}{c.price && <p className="price">{c.price}</p>}
          </Link></li>
        ))}
      </ul>
    </>
  );
}

export type ArticleCard = { id: string; href: string; title: string; excerpt: string; date: string; minutes: number; category: string | null; categoryId: string | null; cover: { id: string; alt: string } | null };
export function ArticleGrid({ locale, items, categories = [] }: { locale: Locale; items: ArticleCard[]; categories?: { id: string; title: string }[] }) {
  const [cat, setCat] = useState("");
  const [q, setQ] = useState("");
  const used = categories.filter((c) => items.some((i) => i.categoryId === c.id));
  const needle = q.trim().toLowerCase();
  const shown = items.filter((i) => (!cat || i.categoryId === cat) && (!needle || `${i.title} ${i.excerpt}`.toLowerCase().includes(needle)));
  return (
    <>
      {categories.length > 0 && items.length > 6 && <div className="f" style={{ maxWidth: "24rem", marginBottom: "1.5rem" }}><label htmlFor="blog-q">{t(locale, "searchBlog")}</label><input id="blog-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>}
      {used.length > 1 && <div className="filters" role="group"><button type="button" className="chip" aria-pressed={!cat} onClick={() => setCat("")}>{t(locale, "all")}</button>{used.map((c) => <button type="button" key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.title}</button>)}</div>}
      {shown.length === 0 && <p role="status">{t(locale, "nothingFound")}</p>}
      <ul className="grid">
        {shown.map((a) => (
          <li key={a.id}><Link className="card" href={a.href}>
            {a.cover && <div className="frame wide"><Image src={`/media/${a.cover.id}`} alt={a.cover.alt} fill sizes="(max-width: 700px) 92vw, 440px" /></div>}
            <h3>{a.title}</h3><p className="mute small">{[a.category, a.date, `${a.minutes} ${t(locale, "minRead")}`].filter(Boolean).join(" · ")}</p>{a.excerpt && <p>{a.excerpt}</p>}
          </Link></li>
        ))}
      </ul>
    </>
  );
}

export function Share({ locale, url, title }: { locale: Locale; url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url), x = encodeURIComponent(title);
  return (
    <div className="actions" aria-label={t(locale, "share")} role="group">
      <span className="mute">{t(locale, "share")}</span>
      <a className="link" href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer">Facebook</a>
      <a className="link" href={`https://t.me/share/url?url=${u}&text=${x}`} target="_blank" rel="noopener noreferrer">Telegram</a>
      <a className="link" href={`https://www.linkedin.com/sharing/share-offsite/?url=${u}`} target="_blank" rel="noopener noreferrer">LinkedIn</a>
      <button type="button" className="link" aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); } }}>{t(locale, copied ? "copied" : "copyLink")}</button>
    </div>
  );
}
