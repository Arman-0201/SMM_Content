"use client";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { Cross } from "./chrome";

export type ProjectCard = {
  id: string; href: string; title: string; summary: string; category: string | null; categoryId: string | null;
  cover: { id: string; alt: string } | null; video: string | null; externalUrl: string | null; reel: boolean;
};

export function Portfolio({ locale, items, categories = [], layout = "grid" }: { locale: Locale; items: ProjectCard[]; categories?: { id: string; title: string }[]; layout?: "grid" | "masonry" | "reels" }) {
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState<ProjectCard | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const used = categories.filter((c) => items.some((i) => i.categoryId === c.id));
  const shown = cat ? items.filter((i) => i.categoryId === cat) : items;
  const reels = layout === "reels";
  return (
    <>
      {used.length > 1 && (
        <div className="filters" role="group">
          <button type="button" className="chip" aria-pressed={!cat} onClick={() => setCat("")}>{t(locale, "all")}</button>
          {used.map((c) => <button type="button" key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.title}</button>)}
        </div>
      )}
      <ul className={layout === "masonry" ? "masonry" : reels ? "grid reels" : "grid"}>
        {shown.map((p, i) => (
          <li key={p.id}>
            <button type="button" className="card" data-track="project_preview" onClick={() => { setOpen(p); dialog.current?.showModal(); }}>
              <span className="vh">{t(locale, "preview")}{reels ? `: ${p.title}` : ""} </span>
              <div className={`frame ${reels || (layout === "masonry" && (p.reel || i % 3 === 1)) ? "reel" : ""}`}>
                {p.cover ? <Image src={`/media/${p.cover.id}`} alt={p.cover.alt} fill sizes={reels ? "(max-width: 600px) 46vw, 260px" : "(max-width: 700px) 92vw, 440px"} /> : <span className="name">{p.title}</span>}
                {(p.video || p.externalUrl) && <span className="playmark"><svg width="14" height="16" viewBox="0 0 14 16" aria-hidden><path d="M0 0l14 8-14 8z" fill="currentColor" /></svg></span>}
              </div>
              {!reels && <><h3>{p.title}</h3>{p.category && <p className="mute small">{p.category}</p>}</>}
            </button>
          </li>
        ))}
      </ul>
      <dialog className="modal" ref={dialog} aria-label={open?.title} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        {open && (
          <div className="modal-in">
            <button type="button" className="icon" aria-label={t(locale, "close")} onClick={() => dialog.current?.close()}><Cross /></button>
            {(open.video || open.cover) && (
              <div className={`frame ${open.video ? "reel" : ""}`}>
                {open.video ? <video src={`/media/${open.video}`} controls playsInline autoPlay poster={open.cover ? `/media/${open.cover.id}` : undefined} style={{ objectFit: "contain" }} /> : <Image src={`/media/${open.cover!.id}`} alt={open.cover!.alt} fill sizes="(max-width: 760px) 92vw, 352px" />}
              </div>
            )}
            <div className="stack">
              {open.category && <p className="mute">{open.category}</p>}
              <h2>{open.title}</h2>
              {open.summary && <p className="lead">{open.summary}</p>}
              <div className="actions">
                <Link className="btn" href={open.href}>{t(locale, "openProject")}</Link>
                {open.externalUrl && <a className="btn ghost" href={open.externalUrl} target="_blank" rel="noopener noreferrer">{t(locale, "viewPost")}</a>}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
