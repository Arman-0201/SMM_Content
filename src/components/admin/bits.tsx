import Link from "next/link";
import type { ReactNode } from "react";
import type { AdminLang } from "@/lib/admin-i18n";
import { tr } from "@/lib/admin-i18n";
import { tStatus } from "@/lib/i18n";

export const statusText = (lang: AdminLang, st: string) => tStatus(lang, st);
export const Status = ({ lang, s }: { lang: AdminLang; s: string }) => <span className={`tag ${["pending", "awaiting_payment", "info_requested", "new"].includes(s) ? "warn" : ["paid", "confirmed", "completed", "active", "won", "sent", "published"].includes(s) ? "good" : ["rejected", "cancelled", "failed", "expired", "lost"].includes(s) ? "bad" : ""}`}>{["new", "in_progress", "won", "lost", "archived", "active", "sent", "failed", "not_configured", "refunded"].includes(s) ? tr(lang, s) : tStatus(lang, s)}</span>;

export function Top({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="top"><h1>{title}</h1><div className="row">{children}</div></div>;
}
export function Filters({ lang, q, selects = [], hidden = {} }: { lang: AdminLang; q?: string; selects?: { name: string; label: string; value: string; options: [string, string][] }[]; hidden?: Record<string, string> }) {
  return (
    <form className="row" style={{ marginBottom: "1rem" }}>
      {Object.entries(hidden).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      {q !== undefined && <input className="in" style={{ width: "16rem" }} type="search" name="q" defaultValue={q} placeholder={tr(lang, "Search")} aria-label={tr(lang, "Search")} />}
      {selects.map((s) => <select key={s.name} className="in" style={{ width: "auto" }} name={s.name} defaultValue={s.value} aria-label={tr(lang, s.label)}><option value="">{tr(lang, s.label)}: {tr(lang, "All")}</option>{s.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
      <button className="btn">{tr(lang, "Apply")}</button>
    </form>
  );
}
export function Pager({ lang, page, total, size, params, path }: { lang: AdminLang; page: number; total: number; size: number; params: Record<string, string>; path: string }) {
  const pages = Math.ceil(total / size);
  if (pages < 2) return null;
  const url = (p: number) => `${path}?${new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(p) })}`;
  return <nav className="row" style={{ marginTop: "1rem" }}>{page > 1 && <Link className="btn sm" href={url(page - 1)}>{tr(lang, "Previous")}</Link>}<span className="mute">{page} / {pages}</span>{page < pages && <Link className="btn sm" href={url(page + 1)}>{tr(lang, "Next")}</Link>}</nav>;
}
export function Table({ lang, head, rows, filtered, empty }: { lang: AdminLang; head: string[]; rows: { key: string; cells: ReactNode[] }[]; filtered?: boolean; empty?: ReactNode }) {
  if (!rows.length) return <div className="empty"><p>{tr(lang, filtered ? "Nothing matches" : "Nothing here yet")}</p>{!filtered && empty}</div>;
  return <div className="table-wrap"><table><thead><tr>{head.map((h, i) => <th key={i}>{tr(lang, h)}</th>)}</tr></thead><tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody></table></div>;
}
