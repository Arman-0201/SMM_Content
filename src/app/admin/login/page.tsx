"use client";
import { useActionState } from "react";
import { loginAction, type AuthResult } from "@/app/actions";
import { useAdmin } from "@/components/admin/ui";

export default function AdminLogin() {
  const { a } = useAdmin();
  const [r, action, busy] = useActionState(loginAction, { ok: false } as AuthResult);
  return (
    <main className="login">
      <h1 translate="no">GOHAR ABROYAN</h1>
      <form className="stack" action={action}>
        <div className="f"><label htmlFor="email">{a("Email")}</label><input id="email" name="email" type="email" autoComplete="username" required /></div>
        <div className="f"><label htmlFor="password">{a("Password")}</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        <div role="alert">{r.error && <p className="note bad">{a(r.error === "rate" ? "Too many attempts. Try again later." : "Wrong email or password.")}</p>}</div>
        <button className="btn solid" disabled={busy}>{a("Log in")}</button>
      </form>
    </main>
  );
}
