"use client";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import * as act from "@/app/admin/actions";
import type { Field } from "@/lib/resources";
import type { SettingKey } from "@/lib/settings";
import { LOCALES, LOCALE_NAMES, type BookingStatus } from "@/lib/types";
import { FieldInput } from "./editor";
import type { MediaItem } from "./media";
import { CopyBox, useAdmin, useRun } from "./ui";

/* ── Lists ── */
export function RowActions({ resource, id, status, ids, index }: { resource: string; id: string; status: string; ids: string[]; index: number }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const move = (d: number) => { const v = [...ids]; [v[index], v[index + d]] = [v[index + d], v[index]]; void run(() => act.reorderDocsAction(resource, v), null); };
  return (
    <div className="row" style={{ flexWrap: "nowrap" }}>
      <button type="button" className="btn quiet sm" aria-label={a("Move up")} disabled={busy || !index} onClick={() => move(-1)}>↑</button>
      <button type="button" className="btn quiet sm" aria-label={a("Move down")} disabled={busy || index === ids.length - 1} onClick={() => move(1)}>↓</button>
      <button type="button" className="btn sm" disabled={busy} onClick={() => run(() => act.setDocStatusAction(resource, [id], status === "published" ? "draft" : status === "archived" ? "draft" : "published"))}>{a(status === "published" ? "Unpublish" : status === "archived" ? "Restore" : "Publish")}</button>
    </div>
  );
}

/* ── Bookings ── */
const STATUS_LABEL: Record<string, string> = { under_review: "Դիտարկել", info_requested: "Հարցնել լրացուցիչ", approved: "Ընդունել", rejected: "Մերժել", awaiting_payment: "Խնդրել վճարում", confirmed: "Հաստատել", completed: "Ավարտել", cancelled: "Չեղարկել", pending: "Սպասող" };
const STATUS_EN: Record<string, string> = { under_review: "Start review", info_requested: "Ask for details", approved: "Approve", rejected: "Decline", awaiting_payment: "Request payment", confirmed: "Confirm", completed: "Complete", cancelled: "Cancel booking", pending: "Reopen" };

type BookingProps = { b: { id: string; status: string; when: string; durationMin: number; priceTotal: number | null; deposit: number | null; currency: string; archived: boolean }; moves: BookingStatus[]; perms: { write: boolean; pay: boolean } };
/** The forms restart whenever the booking changes (`version`); the one-time student link must outlive that. */
export function BookingControls({ version, ...p }: BookingProps & { version: string }) {
  const [invite, setInvite] = useState<string | null>(null);
  return <>{invite && <CopyBox text={invite} label="Send this link to the student. It is shown once:" />}<BookingForms key={version} {...p} setInvite={setInvite} /></>;
}
function BookingForms({ b, moves, perms, setInvite }: BookingProps & { setInvite: (link: string) => void }) {
  const { a, lang, ask, toast } = useAdmin();
  const { run, busy } = useRun();
  const uid = useId();
  const [msg, setMsg] = useState("");
  const [when, setWhen] = useState(b.when);
  const [dur, setDur] = useState(String(b.durationMin));
  const [price, setPrice] = useState({ total: String(b.priceTotal ?? ""), deposit: String(b.deposit ?? ""), currency: b.currency });
  const [pay, setPay] = useState({ amount: "", ref: "" });
  const go = async (to: BookingStatus) => {
    if ((to === "rejected" || to === "cancelled") && !(await ask(lang === "hy" ? `${STATUS_LABEL[to]}?` : `${STATUS_EN[to]}?`, undefined, true))) return;
    const r = await run(() => act.bookingStatusAction(b.id, to, msg), null);
    if (!r) return;
    setMsg("");
    if (r.data?.invite) setInvite(r.data.invite);
    toast(r.data?.mail === "sent" ? { text: a("Email sent") } : r.data?.mail ? { text: a(r.data.mail === "failed" ? "The email could not be delivered." : "Email is not configured, so no message was sent."), bad: true } : { text: a("Saved") });
  };
  return (
    <>
      {perms.write && moves.length > 0 && <div className="panel"><h2>{a("Change status")}</h2>
        <div className="f"><label htmlFor={`${uid}m`}>{a("Message to the customer")}</label><textarea id={`${uid}m`} value={msg} maxLength={2000} onChange={(e) => setMsg(e.target.value)} /><p className="hint">{a("Included in the email and shown on the request page")}</p></div>
        <div className="row">{moves.map((m) => <button type="button" key={m} data-status={m} className={`btn ${m === "approved" || m === "confirmed" ? "solid" : m === "rejected" || m === "cancelled" ? "danger" : ""}`} disabled={busy || (m === "info_requested" && !msg.trim())} onClick={() => go(m)}>{(lang === "hy" ? STATUS_LABEL : STATUS_EN)[m] ?? m}</button>)}</div></div>}
      {perms.write && <form className="panel" onSubmit={(e) => { e.preventDefault(); void run(() => act.bookingScheduleAction(b.id, when, Number(dur))); }}><h2>{a("Schedule")}</h2>
        <div className="two"><div className="f"><label htmlFor={`${uid}w`}>{a("Date")}</label><input id={`${uid}w`} type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} /></div><div className="f"><label htmlFor={`${uid}d`}>{a("Length (minutes)")}</label><input id={`${uid}d`} type="number" min={10} max={1440} required value={dur} onChange={(e) => setDur(e.target.value)} /></div></div>
        <div><button className="btn" disabled={busy}>{a("Set time")}</button></div></form>}
      {perms.pay && <div className="panel"><h2>{a("Payment")}</h2>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => act.bookingPriceAction(b.id, price.total, price.deposit, price.currency)); }}><div className="two">
          <div className="f"><label htmlFor={`${uid}t`}>{a("Total price")}</label><input id={`${uid}t`} type="number" min={0} step="any" value={price.total} onChange={(e) => setPrice({ ...price, total: e.target.value })} /></div>
          <div className="f"><label htmlFor={`${uid}p`}>{a("Deposit")}</label><input id={`${uid}p`} type="number" min={0} step="any" value={price.deposit} onChange={(e) => setPrice({ ...price, deposit: e.target.value })} /></div>
          <div className="f"><label htmlFor={`${uid}c`}>{a("Currency")}</label><select id={`${uid}c`} value={price.currency} onChange={(e) => setPrice({ ...price, currency: e.target.value })}>{["AMD", "USD", "EUR", "RUB"].map((c) => <option key={c}>{c}</option>)}</select></div></div>
          <div><button className="btn" disabled={busy}>{a("Save")}</button></div></form>
        <form className="stack" onSubmit={async (e) => { e.preventDefault(); const r = await run(() => act.recordPaymentAction(b.id, pay.amount, pay.ref)); if (r) { setPay({ amount: "", ref: "" }); if (r.data?.invite) setInvite(r.data.invite); } }}><h3>{a("Record a received payment")}</h3><div className="two">
          <div className="f"><label htmlFor={`${uid}a`}>{a("Amount")}</label><input id={`${uid}a`} type="number" min={1} step="any" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
          <div className="f"><label htmlFor={`${uid}r`}>{a("Transaction reference")}</label><input id={`${uid}r`} value={pay.ref} onChange={(e) => setPay({ ...pay, ref: e.target.value })} /></div></div>
          <div><button className="btn" disabled={busy}>{a("Add")}</button></div></form></div>}
      {perms.write && <div><button type="button" className="btn quiet" disabled={busy} onClick={() => run(() => act.archiveBookingAction(b.id, !b.archived))}>{a(b.archived ? "Restore" : "Archive")}</button></div>}
    </>
  );
}
export function RefundButton({ id }: { id: string }) {
  const { a, ask } = useAdmin();
  const { run, busy } = useRun();
  return <button type="button" className="btn sm" disabled={busy} onClick={async () => { if (await ask("Refund", undefined, true)) await run(() => act.refundPaymentAction(id)); }}>{a("Refund")}</button>;
}
export function NoteForm({ target }: { target: { bookingId?: string; leadId?: string; customerId?: string } }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState("");
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(() => act.addNoteAction(target, v))) setV(""); }}><textarea className="in" aria-label={a("Add note")} value={v} onChange={(e) => setV(e.target.value)} /><p className="hint">{a("Not visible to the customer")}</p><div><button className="btn sm" disabled={busy || !v.trim()}>{a("Add note")}</button></div></form>;
}

/* ── CRM ── */
export function LeadForm({ id, status, category }: { id: string; status: string; category: string }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState({ status, category });
  return <form className="panel" onSubmit={(e) => { e.preventDefault(); void run(() => act.updateLeadAction(id, v)); }}><div className="f"><label htmlFor="l-s">{a("Status")}</label><select id="l-s" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}>{["new", "in_progress", "won", "lost", "archived"].map((s) => <option key={s} value={s}>{a(s)}</option>)}</select></div><div className="f"><label htmlFor="l-c">{a("Category")}</label><input id="l-c" value={v.category} onChange={(e) => setV({ ...v, category: e.target.value })} /></div><div><button className="btn solid" disabled={busy}>{a("Save")}</button></div></form>;
}
export function CustomerForm({ id, value }: { id: string; value: { name: string; phone: string; company: string; category: string; archived: boolean } }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState(value);
  const field = (k: "name" | "phone" | "company" | "category", label: string) => <div className="f"><label htmlFor={`c-${k}`}>{a(label)}</label><input id={`c-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></div>;
  return <form className="panel" onSubmit={(e) => { e.preventDefault(); void run(() => act.updateCustomerAction(id, v)); }}><div className="two">{field("name", "Name")}{field("phone", "Phone")}{field("company", "Company")}{field("category", "Category")}</div><label className="check"><input type="checkbox" checked={v.archived} onChange={(e) => setV({ ...v, archived: e.target.checked })} />{a("Archived")}</label><div><button className="btn solid" disabled={busy}>{a("Save")}</button></div></form>;
}

/* ── Education ── */
export function AttendanceRow({ enrollmentId, sessionId, present, label }: { enrollmentId: string; sessionId: string; present: boolean | null; label: string }) {
  const { run, busy } = useRun();
  return <label className="check"><input type="checkbox" disabled={busy} checked={present === true} onChange={(e) => run(() => act.attendanceAction(enrollmentId, sessionId, e.target.checked), null)} />{label}</label>;
}
export function ProgressForm({ id }: { id: string }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState("");
  const [shared, setShared] = useState(false);
  return <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await run(() => act.progressNoteAction(id, v, shared))) { setV(""); setShared(false); } }}><textarea className="in" aria-label={a("Progress notes")} value={v} onChange={(e) => setV(e.target.value)} /><label className="check"><input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />{a("Show to the student")}</label><div><button className="btn sm" disabled={busy || !v.trim()}>{a("Add note")}</button></div></form>;
}
export function IssueForm({ id, templates, blockers, locale }: { id: string; locale: string; templates: { id: string; title: string }[]; blockers: string[] }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [t, setT] = useState(templates[0]?.id ?? "");
  const [l, setL] = useState(locale);
  if (blockers.length) return <div className="note"><p>{a("Not possible yet")}</p><ul>{blockers.map((b) => <li key={b}>{a(b)}</li>)}</ul></div>;
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => act.issueCertificateAction(id, t, l)); }}><div className="two"><div className="f"><label htmlFor="i-t">{a("Template")}</label><select id="i-t" value={t} onChange={(e) => setT(e.target.value)}>{templates.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></div><div className="f"><label htmlFor="i-l">{a("Language")}</label><select id="i-l" value={l} onChange={(e) => setL(e.target.value)}>{LOCALES.map((x) => <option key={x} value={x}>{LOCALE_NAMES[x]}</option>)}</select></div></div><div><button className="btn solid" disabled={busy}>{a("Issue certificate")}</button></div></form>;
}
export function RevokeButton({ id }: { id: string }) {
  const { a, ask } = useAdmin();
  const { run, busy } = useRun();
  return <button type="button" className="btn sm danger" disabled={busy} onClick={async () => { if (await ask("Revoke", "This cannot be undone.")) await run(() => act.revokeCertificateAction(id, "")); }}>{a("Revoke")}</button>;
}

/* ── System ── */
export function ResendButton({ id }: { id: string }) {
  const { a, toast } = useAdmin();
  const { run, busy } = useRun();
  return <button type="button" className="btn sm" disabled={busy} onClick={async () => { const r = await run(() => act.resendAction(id), null); if (r) toast(r.data?.status === "sent" ? { text: a("Email sent") } : { text: a(r.data?.status === "failed" ? "The email could not be delivered." : "Email is not configured, so no message was sent."), bad: true }); }}>{a("Send again")}</button>;
}

export function UserForm({ user, roles, canInvite }: { user: { id: string | null; name: string; email: string; roleId: string; disabled: boolean; verified: boolean }; roles: { id: string; name: string }[]; canInvite: boolean }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const router = useRouter();
  const [v, setV] = useState({ ...user, password: "" });
  const [link, setLink] = useState<string | null>(null);
  const submit = async (e: FormEvent) => { e.preventDefault(); const r = await run(() => act.saveUserAction(user.id, v)); if (r && !user.id) router.replace(`/admin/users/${r.data!.id}`); if (r) setV((o) => ({ ...o, password: "" })); };
  return (
    <form className="stack" style={{ maxWidth: "44rem" }} onSubmit={submit}>
      {link && <CopyBox text={link} label="Send this link to the student. It is shown once:" />}
      <div className="panel"><div className="two">
        <div className="f"><label htmlFor="u-n">{a("Name")}</label><input id="u-n" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div className="f"><label htmlFor="u-e">{a("Email")}</label><input id="u-e" type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></div>
        <div className="f"><label htmlFor="u-r">{a("Role")}</label><select id="u-r" required value={v.roleId} onChange={(e) => setV({ ...v, roleId: e.target.value })}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
        <div className="f"><label htmlFor="u-p">{a("Password")}</label><input id="u-p" type="password" autoComplete="new-password" minLength={10} value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} /><p className="hint">{a(user.id ? "Leave empty to keep the current one" : "At least 10 characters")}</p></div></div>
        <label className="check"><input type="checkbox" checked={v.verified} onChange={(e) => setV({ ...v, verified: e.target.checked })} />{a("Email verified")}</label>
        <label className="check"><input type="checkbox" checked={v.disabled} onChange={(e) => setV({ ...v, disabled: e.target.checked })} />{a("Account disabled")}</label>
        <div className="row"><button className="btn solid" disabled={busy}>{a("Save")}</button>{user.id && canInvite && <button type="button" className="btn" disabled={busy} onClick={async () => { const r = await run(() => act.inviteLinkAction(user.id!), null); if (r) setLink(r.data!.link); }}>{a("Create set-password link")}</button>}</div></div>
    </form>
  );
}
export function RoleForm({ role, modules, locked }: { role: { id: string | null; name: string; permissions: string[]; system: boolean }; modules: readonly string[]; locked: boolean }) {
  const { a, ask } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState({ name: role.name, permissions: role.permissions });
  const has = (p: string) => v.permissions.includes(p);
  const flip = (p: string, on: boolean) => setV({ ...v, permissions: on ? [...v.permissions, p] : v.permissions.filter((x) => x !== p) });
  return (
    <form className="panel" onSubmit={async (e) => { e.preventDefault(); if (await run(() => act.saveRoleAction(role.id, v)) && !role.id) setV({ name: "", permissions: [] }); }}>
      {role.id ? <h2>{role.name}</h2> : <div className="f"><label htmlFor="r-n">{a("Name")}</label><input id="r-n" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>}
      <div className="table-wrap"><table><thead><tr><th>{a("Permissions")}</th><th>{a("View")}</th><th>{a("Change")}</th></tr></thead><tbody>{modules.map((m) => <tr key={m}><td>{a(m)}</td>{(["read", "write"] as const).map((k) => <td key={k}><input type="checkbox" disabled={locked} aria-label={`${a(m)}: ${a(k === "read" ? "View" : "Change")}`} checked={has(`${m}.${k}`)} onChange={(e) => flip(`${m}.${k}`, e.target.checked)} /></td>)}</tr>)}</tbody></table></div>
      {!locked && <div className="row"><button className="btn solid" disabled={busy}>{a("Save")}</button>{role.id && !role.system && <button type="button" className="btn danger" disabled={busy} onClick={async () => { if (await ask("Delete permanently?")) await run(() => act.deleteRoleAction(role.id!)); }}>{a("Delete")}</button>}</div>}
    </form>
  );
}

type SettingField = { name: string; kind: "text" | "bool" | "number" | "locale" | "theme" | "localized" | "media" };
export function SettingsForm({ group, fields, value, media, canWrite }: { group: SettingKey; fields: SettingField[]; value: Record<string, unknown>; media: MediaItem[]; canWrite: boolean }) {
  const { a } = useAdmin();
  const { run, busy } = useRun();
  const [v, setV] = useState(value);
  const uid = useId();
  const set = (k: string, x: unknown) => setV((o) => ({ ...o, [k]: x }));
  return (
    <form className="panel" id={group} onSubmit={(e) => { e.preventDefault(); void run(() => act.saveSettingsAction(group, v)); }}>
      <h2>{a(group)}</h2>
      {fields.map((f) => {
        if (f.kind === "localized") { const x = (v[f.name] ?? {}) as Record<string, string>; return <fieldset key={f.name} className="stack" style={{ border: 0, padding: 0 }}><legend style={{ fontWeight: 600 }}>{a(f.name)}</legend>{LOCALES.map((l) => <div className="f" key={l}><label className="mute small" htmlFor={`${uid}${f.name}${l}`}>{LOCALE_NAMES[l]}</label>{f.name === "offlineInstructions" || f.name === "description" ? <textarea id={`${uid}${f.name}${l}`} maxLength={500} value={x[l] ?? ""} onChange={(e) => set(f.name, { ...x, [l]: e.target.value })} /> : <input id={`${uid}${f.name}${l}`} value={x[l] ?? ""} onChange={(e) => set(f.name, { ...x, [l]: e.target.value })} />}</div>)}</fieldset>; }
        const type: Field["type"] = f.kind === "bool" ? "bool" : f.kind === "number" ? "number" : f.kind === "media" ? "media" : f.kind === "text" ? "text" : "select";
        return <FieldInput key={f.name} id={`${uid}${f.name}`} f={{ name: f.name, label: f.name, type, options: f.kind === "locale" ? [...LOCALES] : f.kind === "theme" ? ["system", "light", "dark"] : undefined }} value={v[f.name]} onChange={(x) => set(f.name, x ?? "")} options={{}} media={media} />;
      })}
      {canWrite && <div><button className="btn solid" disabled={busy}>{a("Save")}</button></div>}
    </form>
  );
}
