"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deletePageAction, savePageAction, unpublishPageAction } from "@/app/admin/actions";
import type { TrInput } from "@/lib/docs";
import type { Field } from "@/lib/resources";
import { LOCALES, LOCALE_NAMES, SECTION_TYPES, type Locale, type PageSection, type SectionText, type SectionType } from "@/lib/types";
import { TranslationEditor } from "./editor";
import { MediaPicker, type MediaItem } from "./media";
import { RichEditor } from "./rich";
import { useAdmin, useDirty, useRun } from "./ui";

const CTA: SectionType[] = ["hero", "text_image", "cta", "formats", "contact_form"];
const MEDIA: Partial<Record<SectionType, { accept: "image" | "video" | "any"; multiple: boolean }>> = { hero: { accept: "image", multiple: false }, text_image: { accept: "any", multiple: false }, gallery: { accept: "image", multiple: true }, video: { accept: "video", multiple: true } };
const LAYOUTS: Partial<Record<SectionType, string[]>> = { services: ["detailed"], portfolio: ["filter", "masonry"], courses: ["filter"], blog: ["filter"], cta: ["inverted"], testimonials: ["students"] };
const FROM_MODULE: SectionType[] = ["services", "packages", "portfolio", "reels", "courses", "experience", "achievements", "testimonials", "faq", "statistics", "blog"];
const FEATURED: SectionType[] = ["portfolio", "courses", "testimonials", "blog"];
const pageFields: Field[] = [
  { name: "title", label: "Title", type: "text", t: true, required: true, max: 200 }, { name: "seoTitle", label: "SEO title", type: "text", t: true, max: 70 }, { name: "seoDescription", label: "SEO description", type: "textarea", t: true, max: 170 },
];

export function PageBuilder({ page, media, canWrite }: { page: { id: string | null; key: string; system: boolean; status: string; sections: PageSection[]; differs: boolean; tr: TrInput }; media: MediaItem[]; canWrite: boolean }) {
  const { a, ask } = useAdmin();
  const { run, busy } = useRun();
  const router = useRouter();
  const uid = useId();
  const [key, setKey] = useState(page.key);
  const [sections, setSections] = useState(page.sections);
  const [tr, setTr] = useState(page.tr);
  const [open, setOpen] = useState<string | null>(null);
  const [lang, setLang] = useState<Locale>("hy");
  const [adding, setAdding] = useState<SectionType>("text_image");
  const [dirty, setDirty] = useState(false);
  useDirty(dirty);
  const change = (s: PageSection[]) => { setSections(s); setDirty(true); };
  const set = (i: number, p: Partial<PageSection>) => change(sections.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const move = (i: number, d: number) => { const v = [...sections]; [v[i], v[i + d]] = [v[i + d], v[i]]; change(v); };
  const save = async (publish: boolean) => {
    const next = publish ? (Object.fromEntries(Object.entries(tr).map(([l, x]) => [l, x?.data.title && x.status === "draft" ? { ...x, status: "published" } : x])) as TrInput) : tr;
    const r = await run(() => savePageAction(page.id, { key, sections, tr: next, publish }), publish ? "Published" : "Saved");
    if (!r) return null;
    setTr(next); setDirty(false);
    if (!page.id) router.replace(`/admin/pages/${r.data!.id}`);
    return r.data!.id;
  };
  return (
    <div className="cols">
      <div className="stack">
        <div className="top"><h2>{a("Sections")}</h2><div className="row" role="group" aria-label={a("Language")}>{LOCALES.map((l) => <button type="button" key={l} className={`btn sm${l === lang ? " solid" : ""}`} aria-pressed={l === lang} onClick={() => setLang(l)}>{LOCALE_NAMES[l]}</button>)}</div></div>
        {sections.map((s, i) => {
          const x = s.text[lang] ?? {};
          const text = (p: Partial<SectionText>) => set(i, { text: { ...s.text, [lang]: { ...x, ...p } } });
          const fid = `${uid}-${s.id}`;
          const input = (k: keyof SectionText, label: string, area = false) => <div className="f"><label htmlFor={`${fid}${k}`}>{a(label)}</label>{area ? <textarea id={`${fid}${k}`} value={x[k] ?? ""} onChange={(e) => text({ [k]: e.target.value })} /> : <input id={`${fid}${k}`} value={x[k] ?? ""} onChange={(e) => text({ [k]: e.target.value })} />}</div>;
          const link = (k: "ctaHref" | "cta2Href", label: string) => <div className="f"><label htmlFor={`${fid}${k}`}>{a(label)}</label><input id={`${fid}${k}`} placeholder="/book" value={s[k] ?? ""} onChange={(e) => set(i, { [k]: e.target.value })} /></div>;
          return (
            <section className={`sect${s.enabled ? "" : " off"}`} key={s.id} data-section={s.type}>
              <header>
                <button type="button" className="btn quiet" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>{a(s.type)} {x.heading && <span className="mute small">{x.heading}</span>}</button>
                <button type="button" className="btn quiet sm" onClick={() => set(i, { enabled: !s.enabled })}>{a(s.enabled ? "Hide" : "Show")}</button>
                <button type="button" className="btn quiet sm" aria-label={a("Move up")} disabled={!i} onClick={() => move(i, -1)}>↑</button><button type="button" className="btn quiet sm" aria-label={a("Move down")} disabled={i === sections.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="btn quiet sm" onClick={() => change(sections.filter((_, k) => k !== i))}>{a("Remove")}</button>
              </header>
              {open === s.id && <div className="in-sect" key={lang}>
                {input("eyebrow", "Small heading")}{input("heading", "Heading")}{s.type !== "rich_text" && input("body", "Text", true)}
                {(s.type === "rich_text" || s.type === "text_image") && <div className="f"><span className="label">{a("Formatted text")}</span><RichEditor label={a("Formatted text")} value={x.html ?? ""} onChange={(html) => text({ html })} /></div>}
                {CTA.includes(s.type) && <div className="two">{input("ctaLabel", "Button")}{link("ctaHref", "Button link")}{input("cta2Label", "Second button")}{link("cta2Href", "Second button link")}</div>}
                {MEDIA[s.type] && <div className="f"><span className="label">{a(MEDIA[s.type]!.multiple ? "Gallery" : "Image")}</span><MediaPicker {...MEDIA[s.type]!} known={media} value={s.media ?? []} onChange={(m) => set(i, { media: m })} /></div>}
                {FROM_MODULE.includes(s.type) && <><p className="hint">{a("This section takes its items from its own module.")}</p><div className="two">
                  <div className="f"><label htmlFor={`${fid}n`}>{a("How many to show")}</label><input id={`${fid}n`} type="number" min={1} max={50} value={s.limit ?? ""} onChange={(e) => set(i, { limit: e.target.value ? Number(e.target.value) : undefined })} /></div>
                  {FEATURED.includes(s.type) && <label className="check"><input type="checkbox" checked={!!s.featuredOnly} onChange={(e) => set(i, { featuredOnly: e.target.checked })} />{a("Featured first")}</label>}</div></>}
                {LAYOUTS[s.type] && <div className="f"><label htmlFor={`${fid}y`}>{a("Layout")}</label><select id={`${fid}y`} value={s.layout ?? ""} onChange={(e) => set(i, { layout: e.target.value || undefined })}><option value="">{a("Default")}</option>{LAYOUTS[s.type]!.map((y) => <option key={y} value={y}>{a(y)}</option>)}</select></div>}
              </div>}
            </section>);
        })}
        {canWrite && <div className="row"><select className="in" style={{ width: "auto" }} aria-label={a("Type")} value={adding} onChange={(e) => setAdding(e.target.value as SectionType)}>{SECTION_TYPES.map((t) => <option key={t} value={t}>{a(t)}</option>)}</select><button type="button" className="btn" onClick={() => { const id = crypto.randomUUID(); change([...sections, { id, type: adding, enabled: true, text: {} }]); setOpen(id); }}>{a("Add section")}</button></div>}
        <h2 style={{ marginTop: "1rem" }}>{a("Page details")}</h2>
        {!page.id && <div className="f"><label htmlFor={`${uid}key`}>{a("Page address")}</label><input id={`${uid}key`} value={key} placeholder="my-page" onChange={(e) => setKey(e.target.value.toLowerCase())} /></div>}
        <TranslationEditor fields={pageFields} tr={tr} media={media} onChange={(t) => { setTr(t); setDirty(true); }} />
      </div>
      <aside className="panel" style={{ position: "sticky", top: "1rem" }}>
        <p>{a("Status")}: <strong>{a(page.status === "published" ? "Published" : "Draft")}</strong></p>
        {dirty ? <p className="warn">{a("Unsaved changes")}</p> : page.differs && <p className="warn">{a("Draft differs from the live page")}</p>}
        {canWrite && <><button type="button" className="btn solid" disabled={busy} onClick={() => save(true)}>{a("Publish")}</button><button type="button" className="btn" disabled={busy} onClick={() => save(false)}>{a("Save draft")}</button></>}
        {page.id && <button type="button" className="btn" disabled={busy} onClick={async () => { const w = window.open("about:blank", "_blank"); const ok = dirty && canWrite ? await save(false) : page.id; if (ok && w) w.location.href = `/${lang}/preview/${page.id}`; else w?.close(); }}>{a("Preview")}</button>}
        {page.id && page.status === "published" && <a href={`/${lang}${page.key === "home" ? "" : `/${page.key}`}`} target="_blank">{a("View on site")}</a>}
        {canWrite && page.id && page.status === "published" && page.key !== "home" && <button type="button" className="btn" disabled={busy} onClick={() => run(() => unpublishPageAction(page.id!))}>{a("Unpublish")}</button>}
        {canWrite && page.id && !page.system && <button type="button" className="btn danger" disabled={busy} onClick={async () => { if (await ask("Delete permanently?", "This cannot be undone.") && await run(() => deletePageAction(page.id!), null)) router.push("/admin/pages"); }}>{a("Delete")}</button>}
      </aside>
    </div>
  );
}
