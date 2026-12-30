"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deleteDocAction, duplicateDocAction, saveDocAction } from "@/app/admin/actions";
import type { TrInput } from "@/lib/docs";
import type { Field } from "@/lib/resources";
import { FIELD_TYPES, LOCALES, LOCALE_NAMES, type FormField, type Locale } from "@/lib/types";
import { MediaPicker, type MediaItem } from "./media";
import { RichEditor } from "./rich";
import { useAdmin, useDirty, useRun } from "./ui";

export type Options = Record<string, { id: string; title: string }[]>;
type Meta = { key: string; label: string; slug: boolean; path?: string; fields: Field[]; noCreate?: boolean };
type FieldProps = { f: Field; value: unknown; onChange: (v: unknown) => void; options: Options; media: MediaItem[]; id: string };

export function FieldInput({ f, value, onChange, options, media, id }: FieldProps) {
  const { a } = useAdmin();
  const s = typeof value === "string" || typeof value === "number" ? String(value) : "";
  const hint = f.help ?? (f.type === "lines" ? "One per line" : undefined);
  if (f.type === "bool") return <div className="f"><label className="check"><input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{a(f.label)}</label>{hint && <p className="hint">{a(hint)}</p>}</div>;
  if (f.type === "media" || f.type === "gallery") return <div className="f" role="group" aria-label={a(f.label)}><span className="label">{a(f.label)}</span><MediaPicker accept={f.accept ?? (f.type === "gallery" ? "any" : "image")} multiple={f.type === "gallery"} known={media} value={f.type === "gallery" ? ((value as string[]) ?? []) : s ? [s] : []} onChange={(v) => onChange(f.type === "gallery" ? v : (v[0] ?? null))} />{hint && <p className="hint">{a(hint)}</p>}</div>;
  if (f.type === "tags") { const v = (value as string[]) ?? []; return <div className="f" role="group" aria-label={a(f.label)}><span className="label">{a(f.label)}</span><div className="row">{options[f.relation!]?.map((o) => <label className="check" key={o.id}><input type="checkbox" checked={v.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...v, o.id] : v.filter((x) => x !== o.id))} />{o.title}</label>)}{!options[f.relation!]?.length && <Link href="/admin/c/tags">{a("Add new")}</Link>}</div></div>; }
  if (f.type === "formFields") return <FormBuilder value={(value as FormField[]) ?? []} onChange={onChange} />;
  return (
    <div className="f">
      {f.type === "rich" ? <span className="label">{a(f.label)}</span> : <label htmlFor={id}>{a(f.label)}{f.required && " *"}</label>}
      {f.type === "rich" ? <RichEditor value={s} onChange={onChange} label={a(f.label)} />
        : f.type === "textarea" || f.type === "lines" ? <textarea id={id} value={s} maxLength={f.max} onChange={(e) => onChange(e.target.value)} />
          : f.type === "select" ? <select id={id} value={s} onChange={(e) => onChange(e.target.value)}><option value="">{a("Not selected")}</option>{f.options!.map((o) => <option key={o} value={o}>{a(f.name === "weekday" ? `d${o}` : o)}</option>)}</select>
            : f.type === "relation" ? <select id={id} value={s} onChange={(e) => onChange(e.target.value)}><option value="">{a("Not selected")}</option>{options[f.relation!]?.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select>
              : <input id={id} type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "datetime" ? "datetime-local" : "text"} min={f.type === "number" ? 0 : undefined} step={f.type === "number" ? "any" : undefined} maxLength={f.max} value={s} onChange={(e) => onChange(e.target.value)} />}
      {hint && <p className="hint">{a(hint)}</p>}
    </div>
  );
}

const LangTabs = ({ value, onChange, status }: { value: Locale; onChange: (l: Locale) => void; status: (l: Locale) => string }) => (
  <div className="tabs" role="tablist">{LOCALES.map((l) => <button type="button" role="tab" key={l} aria-selected={l === value} onClick={() => onChange(l)}>{LOCALE_NAMES[l]} <span className="langs"><span className={status(l)}>{l.toUpperCase()}</span></span></button>)}</div>
);

/** Per-language editing used by every module and by the page builder. */
export function TranslationEditor({ fields, tr, onChange, slug, path, media, children }: { fields: Field[]; tr: TrInput; onChange: (t: TrInput) => void; slug?: boolean; path?: string; media: MediaItem[]; children?: (l: Locale) => React.ReactNode }) {
  const { a } = useAdmin();
  const uid = useId();
  const [l, setL] = useState<Locale>("hy");
  const cur = tr[l] ?? { status: "draft", slug: "", data: {} };
  const set = (p: Partial<typeof cur>) => onChange({ ...tr, [l]: { ...cur, ...p } });
  const has = (x: Locale) => Object.values(tr[x]?.data ?? {}).some(Boolean);
  return (
    <div className="panel">
      <LangTabs value={l} onChange={setL} status={(x) => (has(x) ? tr[x]!.status : "missing")} />
      {!has(l) && <p className="note">{a("Not translated. This item is hidden in this language.")}</p>}
      {fields.map((f) => <FieldInput key={`${l}-${f.name}`} id={`${uid}-${l}-${f.name}`} f={f} value={cur.data[f.name]} onChange={(v) => set({ data: { ...cur.data, [f.name]: v } })} options={{}} media={media} />)}
      <div className="two">
        {slug && <div className="f"><label htmlFor={`${uid}-slug`}>{a("Address on the site")}</label><input id={`${uid}-slug`} value={cur.slug ?? ""} onChange={(e) => set({ slug: e.target.value })} /><p className="hint">{cur.slug ? `/${l}/${path ?? ""}/${cur.slug}` : a("Empty = made from the title")}</p></div>}
        <div className="f"><label htmlFor={`${uid}-st`}>{a("Translation status")}</label><select id={`${uid}-st`} value={cur.status} onChange={(e) => set({ status: e.target.value })}><option value="draft">{a("Draft")}</option><option value="review">{a("Needs review")}</option><option value="published">{a("Published")}</option></select></div>
      </div>
      {children?.(l)}
    </div>
  );
}

export function DocEditor({ meta, doc, options, media, canWrite }: { meta: Meta; doc: { id: string | null; status: string; values: Record<string, unknown>; tr: TrInput }; options: Options; media: MediaItem[]; canWrite: boolean }) {
  const { a, ask } = useAdmin();
  const { run, busy } = useRun();
  const router = useRouter();
  const uid = useId();
  const [values, setValues] = useState(doc.values);
  const [tr, setTr] = useState(doc.tr);
  const [dirty, setDirty] = useState(false);
  useDirty(dirty);
  const own = meta.fields.filter((f) => !f.t), localized = meta.fields.filter((f) => f.t);
  const save = async (status: string) => {
    let next = tr;
    if (status === "published") { // publishing covers every language that has been filled in, unless it is marked for review
      next = Object.fromEntries(Object.entries(tr).map(([l, x]) => [l, x && Object.values(x.data).some(Boolean) && x.status === "draft" ? { ...x, status: "published" } : x])) as TrInput;
    }
    const r = await run(() => saveDocAction(meta.key, { id: doc.id, status, values, tr: next }));
    if (!r) return;
    setTr(next); setDirty(false);
    if (!doc.id) router.replace(`/admin/c/${meta.key}/${r.data!.id}`);
  };
  const slug = tr.hy?.slug || tr.ru?.slug || tr.en?.slug;
  const slugLang = LOCALES.find((l) => tr[l]?.slug && tr[l]?.status === "published");
  return (
    <form className="cols" onSubmit={(e) => { e.preventDefault(); void save(doc.id ? doc.status : "draft"); }}>
      <div className="stack">
        {localized.length > 0 && <TranslationEditor fields={localized} tr={tr} media={media} slug={meta.slug} path={meta.path} onChange={(t) => { setTr(t); setDirty(true); }} />}
        {own.length > 0 && <div className="panel"><div className={own.some((f) => f.type === "formFields") ? "stack" : "two"}>{own.map((f) => <FieldInput key={f.name} id={`${uid}-${f.name}`} f={f} value={values[f.name]} options={options} media={media} onChange={(v) => { setValues((o) => ({ ...o, [f.name]: v })); setDirty(true); }} />)}</div></div>}
      </div>
      <aside className="panel" style={{ position: "sticky", top: "1rem" }}>
        <p>{a("Status")}: <strong>{a({ draft: "Draft", published: "Published", archived: "Archived" }[doc.status] ?? doc.status)}</strong></p>
        {dirty && <p className="warn">{a("Unsaved changes")}</p>}
        {canWrite && <>
          <button type="button" className="btn solid" disabled={busy} onClick={() => save("published")}>{a(doc.status === "published" ? "Save" : "Publish")}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => save("draft")}>{a(doc.status === "published" ? "Unpublish" : "Save draft")}</button>
          {localized.length > 0 && <p className="hint">{a("Publish makes every filled-in language visible.")}</p>}
          {doc.id && <><button type="button" className="btn" disabled={busy} onClick={() => save(doc.status === "archived" ? "draft" : "archived")}>{a(doc.status === "archived" ? "Restore" : "Archive")}</button>
            {!meta.noCreate && <><button type="button" className="btn" disabled={busy || dirty} onClick={async () => { const r = await run(() => duplicateDocAction(meta.key, doc.id!)); if (r) router.push(`/admin/c/${meta.key}/${r.data!.id}`); }}>{a("Duplicate")}</button>
              <button type="button" className="btn danger" disabled={busy} onClick={async () => { if (await ask("Delete permanently?", "This cannot be undone.") && await run(() => deleteDocAction(meta.key, doc.id!), null)) { setDirty(false); router.push(`/admin/c/${meta.key}`); } }}>{a("Delete")}</button></>}</>}
        </>}
        {slug && slugLang && meta.path && doc.status === "published" && <a href={`/${slugLang}/${meta.path}/${tr[slugLang]!.slug}`} target="_blank">{a("View on site")}</a>}
      </aside>
    </form>
  );
}

function FormBuilder({ value, onChange }: { value: FormField[]; onChange: (v: FormField[]) => void }) {
  const { a } = useAdmin();
  const uid = useId();
  const [open, setOpen] = useState(-1);
  const set = (i: number, p: Partial<FormField>) => onChange(value.map((f, k) => (k === i ? { ...f, ...p } : f)));
  const move = (i: number, d: number) => { const v = [...value]; [v[i], v[i + d]] = [v[i + d], v[i]]; onChange(v); setOpen(i + d); };
  return (
    <div className="stack">
      <h2>{a("Fields")}</h2>
      {value.map((f, i) => (
        <div className={`sect${f.enabled === false ? " off" : ""}`} key={i}>
          <header>
            <button type="button" className="btn quiet" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>{f.label.hy || f.label.en || f.key}{f.required && " *"} <span className="mute small">{f.type}</span></button>
            <button type="button" className="btn quiet sm" aria-label={a("Move up")} disabled={!i} onClick={() => move(i, -1)}>↑</button><button type="button" className="btn quiet sm" aria-label={a("Move down")} disabled={i === value.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="btn quiet sm" onClick={() => { onChange(value.filter((_, k) => k !== i)); setOpen(-1); }}>{a("Remove")}</button>
          </header>
          {open === i && <div className="in-sect">
            <div className="two">
              <div className="f"><label htmlFor={`${uid}k`}>{a("Field key")}</label><input id={`${uid}k`} value={f.key} pattern="[a-zA-Z][a-zA-Z0-9_]*" onChange={(e) => set(i, { key: e.target.value })} /></div>
              <div className="f"><label htmlFor={`${uid}t`}>{a("Type")}</label><select id={`${uid}t`} value={f.type} onChange={(e) => set(i, { type: e.target.value as FormField["type"] })}>{FIELD_TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
              {LOCALES.map((l) => <div className="f" key={l}><label htmlFor={`${uid}l${l}`}>{a("Label")} ({l.toUpperCase()})</label><input id={`${uid}l${l}`} value={f.label[l] ?? ""} onChange={(e) => set(i, { label: { ...f.label, [l]: e.target.value } })} /></div>)}
              {LOCALES.map((l) => <div className="f" key={`h${l}`}><label htmlFor={`${uid}h${l}`}>{a("Hint")} ({l.toUpperCase()})</label><input id={`${uid}h${l}`} value={f.help?.[l] ?? ""} onChange={(e) => set(i, { help: { ...f.help, [l]: e.target.value } })} /></div>)}
            </div>
            <div className="row"><label className="check"><input type="checkbox" checked={!!f.required} onChange={(e) => set(i, { required: e.target.checked })} />{a("Required")}</label><label className="check"><input type="checkbox" checked={f.enabled !== false} onChange={(e) => set(i, { enabled: e.target.checked })} />{a("Enabled")}</label></div>
            {(f.type === "select" || f.type === "multiselect") && <div className="stack"><h3>{a("Options")}</h3>{(f.options ?? []).map((o, k) => { const upd = (p: Partial<typeof o>) => set(i, { options: f.options!.map((x, m) => (m === k ? { ...x, ...p } : x)) }); return <div className="row" key={k} style={{ flexWrap: "nowrap" }}><input className="in" aria-label={a("Value")} placeholder={a("Value")} value={o.value} onChange={(e) => upd({ value: e.target.value })} />{LOCALES.map((l) => <input className="in" key={l} aria-label={l} placeholder={l.toUpperCase()} value={o.label[l] ?? ""} onChange={(e) => upd({ label: { ...o.label, [l]: e.target.value } })} />)}<button type="button" className="btn quiet sm" aria-label={a("Remove")} onClick={() => set(i, { options: f.options!.filter((_, m) => m !== k) })}>✕</button></div>; })}<div><button type="button" className="btn sm" onClick={() => set(i, { options: [...(f.options ?? []), { value: "", label: {} }] })}>{a("Add option")}</button></div></div>}
            <div className="two"><div className="f"><label htmlFor={`${uid}s`}>{a("Show only if")}</label><select id={`${uid}s`} value={f.showIf?.field ?? ""} onChange={(e) => set(i, { showIf: e.target.value ? { field: e.target.value, in: f.showIf?.in ?? [] } : undefined })}><option value="">{a("Always")}</option>{value.filter((x) => x.key !== f.key && x.options?.length).map((x) => <option key={x.key} value={x.key}>{x.label.hy || x.key}</option>)}</select></div>
              {f.showIf && <div className="f"><label htmlFor={`${uid}v`}>{a("is one of (comma separated)")}</label><input id={`${uid}v`} defaultValue={f.showIf.in.join(", ")} onChange={(e) => set(i, { showIf: { field: f.showIf!.field, in: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) } })} /></div>}</div>
          </div>}
        </div>))}
      <div><button type="button" className="btn" onClick={() => { onChange([...value, { key: `field_${value.length + 1}`, type: "text", label: {}, enabled: true }]); setOpen(value.length); }}>{a("Add field")}</button></div>
    </div>
  );
}
