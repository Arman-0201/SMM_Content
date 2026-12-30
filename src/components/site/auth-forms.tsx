"use client";
import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { forgotAction, loginAction, profileAction, registerAction, resendVerification, resetAction, verifyAction, type AuthResult } from "@/app/actions";
import { t, type MsgKey } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

const START: AuthResult = { ok: false };
const MSG: Record<NonNullable<AuthResult["error"]>, MsgKey> = { badLogin: "badLogin", rate: "err.rate", form: "err.form", badLink: "badLink", emailOff: "emailOff" };

function Field({ locale, name, type = "text", label, auto, hint, value, optional, min }: { locale: Locale; name: string; type?: string; label: MsgKey; auto?: string; hint?: MsgKey; value?: string; optional?: boolean; min?: number }) {
  return <div className="f"><label htmlFor={`a-${name}`}>{t(locale, label)}</label><input id={`a-${name}`} name={name} type={type} autoComplete={auto} required={!optional} minLength={min} maxLength={200} defaultValue={value} aria-describedby={hint ? `a-${name}-h` : undefined} />{hint && <p className="hint" id={`a-${name}-h`}>{t(locale, hint)}</p>}</div>;
}
const Err = ({ locale, r }: { locale: Locale; r: AuthResult }) => <div role="alert">{r.error && <p className="note bad">{t(locale, MSG[r.error])}</p>}</div>;
const Shell = ({ title, children }: { title: string; children: ReactNode }) => <div className="wrap"><div className="auth"><h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)" }}>{title}</h1>{children}</div></div>;

export function LoginForm({ locale }: { locale: Locale }) {
  const [r, action, busy] = useActionState(loginAction, START);
  return (
    <Shell title={t(locale, "login")}>
      <form className="form" action={action}><input type="hidden" name="locale" value={locale} />
        <Field locale={locale} name="email" type="email" label="email" auto="username" /><Field locale={locale} name="password" type="password" label="password" auto="current-password" />
        <Err locale={locale} r={r} /><button className="btn" disabled={busy}>{t(locale, "login")}</button></form>
      <p><Link href={`/${locale}/forgot`}>{t(locale, "forgot")}</Link></p><p>{t(locale, "noAccount")} <Link href={`/${locale}/register`}>{t(locale, "register")}</Link></p>
    </Shell>
  );
}
export function RegisterForm({ locale }: { locale: Locale }) {
  const [r, action, busy] = useActionState(registerAction, START);
  return (
    <Shell title={t(locale, "register")}>
      {r.done ? <><p className="note" role="status">{t(locale, r.error === "emailOff" ? "emailOff" : "linkSent")}</p><Link className="btn" href={`/${locale}/login`}>{t(locale, "login")}</Link></> : (
        <form className="form" action={action}><input type="hidden" name="locale" value={locale} />
          <Field locale={locale} name="name" label="name" auto="name" /><Field locale={locale} name="email" type="email" label="email" auto="email" /><Field locale={locale} name="password" type="password" label="password" auto="new-password" hint="passwordHelp" min={10} />
          <div className="hp" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
          <Err locale={locale} r={r} /><button className="btn" disabled={busy}>{t(locale, "register")}</button></form>)}
      <p>{t(locale, "hasAccount")} <Link href={`/${locale}/login`}>{t(locale, "login")}</Link></p>
    </Shell>
  );
}
export function ForgotForm({ locale }: { locale: Locale }) {
  const [r, action, busy] = useActionState(forgotAction, START);
  return (
    <Shell title={t(locale, "resetTitle")}>
      {r.done ? <p className="note" role="status">{t(locale, "linkSent")}</p> : <form className="form" action={action}><Field locale={locale} name="email" type="email" label="email" auto="email" /><Err locale={locale} r={r} /><button className="btn" disabled={busy}>{t(locale, "sendLink")}</button></form>}
    </Shell>
  );
}
export function ResetForm({ locale, token }: { locale: Locale; token: string }) {
  const [r, action, busy] = useActionState(resetAction, START);
  return (
    <Shell title={t(locale, "setPassword")}>
      {r.done ? <><p className="note" role="status">{t(locale, "saved")}</p><Link className="btn" href={`/${locale}/login`}>{t(locale, "login")}</Link></> : (
        <form className="form" action={action}><input type="hidden" name="token" value={token} /><Field locale={locale} name="password" type="password" label="newPassword" auto="new-password" hint="passwordHelp" min={10} /><Err locale={locale} r={r} /><button className="btn" disabled={busy}>{t(locale, "setPassword")}</button></form>)}
    </Shell>
  );
}
/** A button rather than an automatic action: mail scanners open links and would use up the token. */
export function VerifyForm({ locale, token }: { locale: Locale; token: string }) {
  const [r, action, busy] = useActionState(verifyAction, START);
  return (
    <Shell title={t(locale, "verifyEmail")}>
      {r.done ? <><p className="note" role="status">{t(locale, "verified")}</p><Link className="btn" href={`/${locale}/portal`}>{t(locale, "portal")}</Link></> : <form className="form" action={action}><input type="hidden" name="token" value={token} /><Field locale={locale} name="password" type="password" label="password" auto="current-password" /><Err locale={locale} r={r} /><button className="btn" disabled={busy}>{t(locale, "verifyEmail")}</button></form>}
    </Shell>
  );
}
export function VerifyNotice({ locale }: { locale: Locale }) {
  const [r, action, busy] = useActionState(async () => resendVerification(), START);
  return <div className="note stack" style={{ marginBottom: "2rem" }}><p>{t(locale, "verifyNeeded")}</p>{r.done ? <p role="status">{t(locale, "linkSent")}</p> : <form action={action}><Err locale={locale} r={r} /><button className="btn sm" disabled={busy}>{t(locale, "verifySend")}</button></form>}</div>;
}
export function ProfileForm({ locale, user }: { locale: Locale; user: { name: string; email: string; phone: string | null } }) {
  const [r, action, busy] = useActionState(profileAction, START);
  return (
    <form className="form" action={action}>
      <p className="mute">{user.email}</p>
      <Field locale={locale} name="name" label="name" auto="name" value={user.name} /><Field locale={locale} name="phone" type="tel" label="phone" auto="tel" value={user.phone ?? ""} optional />
      <Field locale={locale} name="current" type="password" label="currentPassword" auto="current-password" optional /><Field locale={locale} name="password" type="password" label="newPassword" auto="new-password" hint="passwordHelp" optional min={10} />
      <Err locale={locale} r={r} />{r.done && <p className="note" role="status">{t(locale, "saved")}</p>}
      <button className="btn" disabled={busy}>{t(locale, "save")}</button>
    </form>
  );
}
