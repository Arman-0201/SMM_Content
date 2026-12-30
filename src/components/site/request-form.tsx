"use client";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { submitBooking, submitLead, type SubmitResult } from "@/app/actions";
import { isVisible, labelOf, validateAnswers, type Answers, type FieldErrors } from "@/lib/forms";
import { chipDate, formatDate, t, type MsgKey } from "@/lib/i18n";
import { dateKey, timeKey, TZ } from "@/lib/time";
import type { FormField, Locale } from "@/lib/types";
import { trackEvent } from "./chrome";

export type CohortOption = { id: string; name: string; startsAt: Date | null; seatsLeft: number; open: boolean; location: string | null };
type Props = {
  locale: Locale; mode: "booking" | "contact" | "brief"; fields: FormField[];
  target?: { serviceId?: string; packageId?: string; courseId?: string };
  slots?: boolean; cohorts?: CohortOption[]; user?: { name: string; email: string; phone: string | null } | null;
};
type SlotState = { state: "loading" | "error" } | { state: "ready"; slots: string[] };

export function RequestForm({ locale, mode, fields, target = {}, slots: wantsSlots, cohorts = [], user }: Props) {
  const uid = useId();
  const form = useRef<HTMLFormElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [who, setWho] = useState({ name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "", preferred: "email", website: "" });
  const [agree, setAgree] = useState(false);
  const [cohortId, setCohort] = useState(cohorts.filter((c) => c.open).length === 1 ? cohorts.find((c) => c.open)!.id : "");
  const [slot, setSlot] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<MsgKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Extract<SubmitResult, { ok: true }> | null>(null);
  const [slotKey, reloadSlots] = useState(0);

  useEffect(() => { if (result) done.current?.focus(); }, [result]);
  const set = (k: string, v: unknown) => { setAnswers((a) => ({ ...a, [k]: v })); setErrors(({ [k]: _drop, ...rest }) => { void _drop; return rest; }); };
  const err = (k: string) => errors[k] && <p className="err" id={`${uid}-${k}-e`}>{t(locale, `err.${errors[k]}` as MsgKey)}</p>;
  const aria = (k: string) => ({ "aria-invalid": errors[k] ? true : undefined, "aria-describedby": errors[k] ? `${uid}-${k}-e` : undefined, "data-field": k });
  const focusFirst = () => requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: FieldErrors = { ...validateAnswers(fields, answers).errors };
    if (!who.name.trim()) local.name = "required";
    if (!who.email.trim()) local.email = "required"; else if (!/^\S+@\S+\.\S{2,}$/.test(who.email.trim())) local.email = "invalid";
    if (who.preferred === "phone" && !who.phone.trim()) local.phone = "required";
    if (!agree) local.agree = "required";
    if (cohorts.length && !cohortId) local.cohort = "required";
    if (Object.keys(local).length) { setErrors(local); setFailure("err.form"); focusFirst(); return; }
    if (files.length > 3 || files.reduce((n, f) => n + f.size, 0) > 3.9 * 1024 * 1024) { setFailure("err.file"); return; }
    setBusy(true); setFailure(null); setErrors({});
    const fd = new FormData();
    fd.set("data", JSON.stringify({ ...who, ...target, agree, locale, answers, kind: mode, cohortId: cohortId || undefined, startsAt: slot || undefined }));
    files.forEach((f) => fd.append("files", f));
    let r: SubmitResult;
    try { r = await (mode === "booking" ? submitBooking(fd) : submitLead(fd)); } catch { r = { ok: false, error: "server" }; }
    setBusy(false);
    if (r.ok) { setResult(r); trackEvent(`${mode}_submit`, locale); return; }
    setFailure(`err.${r.error}` as MsgKey);
    if (r.fields) { setErrors(r.fields); focusFirst(); }
    if (r.error === "slot") { setSlot(""); reloadSlots((n) => n + 1); }
  }

  if (result) return (
    <div className="stack" ref={done} tabIndex={-1} role="status" style={{ outline: "none" }}>
      <h2>{t(locale, result.confirmed ? "st.confirmed" : "sentTitle")}</h2>
      <p className="lead">{t(locale, result.confirmed ? "confirmedText" : mode === "contact" ? "contactSent" : "sentText")}</p>
      {result.reference && <p>{t(locale, "sentRef")}: <strong data-testid="reference">{result.reference}</strong></p>}
      {result.token && <><p className="mute">{t(locale, "saveLink")}</p><Link className="btn" href={`/${locale}/request/${result.token}`}>{t(locale, "trackRequest")}</Link></>}
    </div>
  );

  const visible = fields.filter((f) => isVisible(f, fields, answers));
  return (
    <form className="form" ref={form} onSubmit={submit} noValidate>
      {cohorts.length > 0 && (
        <fieldset>
          <legend>{t(locale, "groups")}</legend>
          <div className="checks" {...aria("cohort")} tabIndex={-1}>
            {cohorts.map((c) => (
              <label key={c.id} className="check">
                <input type="radio" name="cohort" disabled={!c.open} checked={cohortId === c.id} onChange={() => { setCohort(c.id); setErrors(({ cohort: _d, ...r }) => { void _d; return r; }); }} />
                <span><strong>{c.name}</strong><br /><span className="small mute">{[formatDate(c.startsAt, locale), c.location, c.open ? `${c.seatsLeft} ${t(locale, "seats")}` : t(locale, "full")].filter(Boolean).join(" · ")}</span></span>
              </label>
            ))}
          </div>
          {err("cohort")}
        </fieldset>
      )}
      {wantsSlots && <Slots key={slotKey} locale={locale} id={target.courseId ?? target.serviceId ?? ""} value={slot} onChange={setSlot} />}
      {visible.length > 0 && <fieldset>{visible.map((f) => {
        const id = `${uid}-${f.key}`;
        const label = labelOf(f.label, locale, f.key);
        const help = labelOf(f.help, locale);
        const v = answers[f.key];
        const tag = !f.required && <span className="mute" style={{ fontWeight: 400 }}> ({t(locale, "optional")})</span>;
        if (f.type === "checkbox") return <div className="f" key={f.key}><label className="check"><input type="checkbox" checked={v === true} onChange={(e) => set(f.key, e.target.checked)} {...aria(f.key)} />{label}</label>{err(f.key)}</div>;
        if (f.type === "multiselect") return (
          <div className="f" key={f.key} role="group" aria-labelledby={id}><span className="label" id={id}>{label}{tag}</span>
            <div className="checks">{f.options?.map((o) => { const list = (v as string[] | undefined) ?? []; return <label className="check" key={o.value}><input type="checkbox" checked={list.includes(o.value)} onChange={(e) => set(f.key, e.target.checked ? [...list, o.value] : list.filter((x) => x !== o.value))} />{labelOf(o.label, locale, o.value)}</label>; })}</div>{err(f.key)}</div>);
        if (f.type === "select" && (f.options?.length ?? 0) <= 4) return (
          <div className="f" key={f.key} role="radiogroup" aria-labelledby={id} aria-required={f.required}><span className="label" id={id}>{label}{tag}</span>
            <div className="checks">{f.options?.map((o, i) => <label className="check" key={o.value}><input type="radio" name={id} checked={v === o.value} onChange={() => set(f.key, o.value)} {...(i === 0 ? aria(f.key) : {})} />{labelOf(o.label, locale, o.value)}</label>)}</div>{err(f.key)}</div>);
        const common = { id, required: f.required, ...aria(f.key) };
        return (
          <div className="f" key={f.key}><label htmlFor={id}>{label}{tag}</label>
            {f.type === "select" ? <select {...common} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)}><option value="">{t(locale, "select")}</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{labelOf(o.label, locale, o.value)}</option>)}</select>
              : f.type === "textarea" ? <textarea {...common} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />
                : f.type === "file" ? <input {...common} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.pdf,.mp4" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
                  : <input {...common} type={f.type} min={f.type === "number" ? 0 : undefined} placeholder={f.type === "url" ? "https://" : undefined} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} />}
            {(help || f.type === "file") && <p className="hint">{help || t(locale, "filesHelp")}</p>}{err(f.key)}</div>);
      })}</fieldset>}
      <fieldset>
        <legend>{t(locale, "yourDetails")}</legend>
        <div className="f"><label htmlFor={`${uid}-name`}>{t(locale, "name")}</label><input id={`${uid}-name`} autoComplete="name" required value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} {...aria("name")} />{err("name")}</div>
        <div className="two">
          <div className="f"><label htmlFor={`${uid}-email`}>{t(locale, "email")}</label><input id={`${uid}-email`} type="email" autoComplete="email" required value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} {...aria("email")} />{err("email")}</div>
          <div className="f"><label htmlFor={`${uid}-phone`}>{t(locale, "phone")}{who.preferred !== "phone" && <span className="mute" style={{ fontWeight: 400 }}> ({t(locale, "optional")})</span>}</label><input id={`${uid}-phone`} type="tel" autoComplete="tel" value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} {...aria("phone")} />{err("phone")}</div>
        </div>
        <div className="f" role="radiogroup" aria-labelledby={`${uid}-pref`}><span className="label" id={`${uid}-pref`}>{t(locale, "preferred")}</span>
          <div className="checks">{(["email", "phone"] as const).map((p) => <label className="check" key={p}><input type="radio" name={`${uid}-pref`} checked={who.preferred === p} onChange={() => setWho({ ...who, preferred: p })} />{t(locale, p === "email" ? "byEmail" : "byPhone")}</label>)}</div></div>
        <div className="hp" aria-hidden><label>Website<input tabIndex={-1} autoComplete="off" value={who.website} onChange={(e) => setWho({ ...who, website: e.target.value })} /></label></div>
        <div className="f"><label className="check" style={{ fontWeight: 400 }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} {...aria("agree")} /><span>{t(locale, "agree")} <Link href={`/${locale}/privacy`} target="_blank">{t(locale, "privacy")}</Link></span></label>{err("agree")}</div>
      </fieldset>
      <div role="alert">{failure && <p className="note bad">{t(locale, failure)}</p>}</div>
      <button className="btn" disabled={busy} aria-busy={busy}>{t(locale, busy ? "sending" : mode === "contact" ? "sendMessage" : "send")}</button>
    </form>
  );
}

function Slots({ locale, id, value, onChange }: { locale: Locale; id: string; value: string; onChange: (v: string) => void }) {
  const [s, setS] = useState<SlotState>({ state: "loading" });
  const [day, setDay] = useState("");
  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/slots?id=${id}`, { signal: ac.signal }).then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((d: { slots: string[] }) => setS({ state: "ready", slots: d.slots })).catch(() => { if (!ac.signal.aborted) setS({ state: "error" }); });
    return () => ac.abort();
  }, [id]);
  const days = useMemo(() => {
    const m = new Map<string, string[]>();
    if (s.state === "ready") for (const x of s.slots) { const k = dateKey(new Date(x), TZ); m.set(k, [...(m.get(k) ?? []), x]); }
    return m;
  }, [s]);
  const active = day || [...days.keys()][0];
  return (
    <fieldset>
      <legend>{t(locale, "chooseTime")}</legend>
      {s.state === "loading" ? <p className="mute" role="status">…</p> : !days.size ? <p className="note">{t(locale, "noSlots")}</p> : <>
        <div className="days">{[...days.keys()].map((d) => <button type="button" key={d} className="chip" aria-pressed={d === active} onClick={() => setDay(d)}>{chipDate(d, locale)}</button>)}</div>
        <div className="slots">{days.get(active)?.map((x) => <button type="button" key={x} className="chip" aria-pressed={x === value} onClick={() => onChange(x === value ? "" : x)}>{timeKey(new Date(x), TZ)}</button>)}</div>
        <p className="hint">{t(locale, "tzNote")}</p></>}
    </fieldset>
  );
}
