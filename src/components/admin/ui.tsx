"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Result } from "@/app/admin/actions";
import { tr, type AdminLang } from "@/lib/admin-i18n";

type Toast = { text: string; bad?: boolean };
type Ask = { title: string; text?: string; danger?: boolean; done: (ok: boolean) => void };
const Ctx = createContext<{ lang: AdminLang; blob: boolean; toast: (t: Toast) => void; ask: (title: string, text?: string, danger?: boolean) => Promise<boolean> }>(null!);

export const useAdmin = () => {
  const c = useContext(Ctx);
  const a = useCallback((s: string) => tr(c.lang, s), [c.lang]);
  return { ...c, a };
};

/** Runs a server action with a busy flag, a truthful toast and a data refresh. */
export function useRun() {
  const { a, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<Result<T>>, ok: string | null = "Saved"): Promise<{ data?: T } | null> => {
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) { toast({ text: a(r.error), bad: true }); return null; }
      if (ok) toast({ text: a(ok) });
      router.refresh();
      return { data: r.data };
    } catch { toast({ text: a("Could not reach the server"), bad: true }); return null; } finally { setBusy(false); }
  }, [a, toast, router]);
  return { run, busy };
}

export function AdminProvider({ lang, blob, children }: { lang: AdminLang; blob: boolean; children: ReactNode }) {
  const [msg, setMsg] = useState<Toast | null>(null);
  const [q, setQ] = useState<Ask | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toast = useCallback((t: Toast) => { setMsg(t); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(null), t.bad ? 9000 : 3500); }, []);
  const ask = useCallback((title: string, text?: string, danger = true) => new Promise<boolean>((done) => { setQ({ title, text, danger, done }); }), []);
  useEffect(() => { if (q) dlg.current?.showModal(); }, [q]);
  const answer = (ok: boolean) => { q?.done(ok); setQ(null); dlg.current?.close(); };
  return (
    <Ctx value={{ lang, blob, toast, ask }}>
      {children}
      <div aria-live="polite" role="status">{msg && <div className={`toast${msg.bad ? " err" : ""}`}>{msg.text}</div>}</div>
      <dialog className="sm" ref={dlg} onCancel={() => answer(false)}>
        {q && <div className="stack"><h2>{tr(lang, q.title)}</h2>{q.text && <p>{tr(lang, q.text)}</p>}<div className="row"><button type="button" className={`btn ${q.danger ? "danger" : "solid"}`} onClick={() => answer(true)}>{tr(lang, q.title.replace("?", "")).split(" ").length < 3 ? tr(lang, q.title.replace("?", "")) : tr(lang, q.danger ? "Delete" : "Apply")}</button><button type="button" className="btn" onClick={() => answer(false)}>{tr(lang, "Cancel")}</button></div></div>}
      </dialog>
    </Ctx>
  );
}

export type NavGroup = { label: string; items: { href: string; label: string; count?: number }[] };
export function Shell({ groups, user, children, logout }: { groups: NavGroup[]; user: string; children: ReactNode; logout: ReactNode }) {
  const { a, lang } = useAdmin();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const is = (href: string) => (href === "/admin" ? path === href : path === href.split("?")[0] || path.startsWith(`${href.split("?")[0]}/`));
  return (
    <div className="shell">
      <aside className={`side${open ? " open" : ""}`} onClick={(e) => { if ((e.target as Element).closest("a")) setOpen(false); }}>
        <Link className="brand" href="/admin" translate="no">GOHAR ABROYAN</Link>
        {open && <button type="button" className="btn quiet" onClick={() => setOpen(false)}>{a("Close")}</button>}
        <nav>{groups.map((g) => (
          <details key={g.label} open={g.items.some((i) => is(i.href)) || g.label === "Requests" || undefined}>
            <summary>{a(g.label)}</summary>
            {g.items.map((i) => <Link key={i.href} className="item" href={i.href} aria-current={is(i.href) && (!i.href.includes("?") || false) ? "page" : undefined}><span>{a(i.label)}</span>{i.count ? <strong>{i.count}</strong> : null}</Link>)}
          </details>))}</nav>
      </aside>
      <div className="main">
        <header className="bar">
          <button type="button" className="btn sm menu" aria-expanded={open} onClick={() => setOpen(true)}>{a("Menu")}</button>
          <a className="btn quiet sm" href="/" target="_blank">{a("Open website")}</a>
          <button type="button" className="btn quiet sm" onClick={() => { const n = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = n; try { localStorage.setItem("theme", n); } catch { /* not persisted */ } }}>{a("Switch theme")}</button>
          <button type="button" className="btn quiet sm" lang={lang === "hy" ? "en" : "hy"} onClick={() => { document.cookie = `admin_lang=${lang === "hy" ? "en" : "hy"};path=/admin;max-age=31536000;samesite=lax`; location.reload(); }}>{lang === "hy" ? "English" : "Հայերեն"}</button>
          <span className="mute">{user}</span>{logout}
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}

export function CopyBox({ text, label }: { text: string; label: string }) {
  const { a, toast } = useAdmin();
  return <div className="note stack"><p>{a(label)}</p><input className="in" readOnly value={text} onFocus={(e) => e.target.select()} aria-label={a(label)} /><div><button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast({ text: a("Copied") }), () => undefined)}>{a("Copy link")}</button></div></div>;
}

/** Warns before leaving with unsaved edits. */
export function useDirty(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
