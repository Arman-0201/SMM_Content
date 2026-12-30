import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { integrations } from "./env";
import type { Locale } from "./types";

const { notifications, emailTemplates, translations } = schema;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");

function layout(text: string) {
  const html = esc(text).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#000">${u}</a>`).replace(/\n/g, "<br>");
  return `<!doctype html><body style="margin:0;background:#fff;color:#111;font:16px/1.6 Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:32px 24px"><p style="font-weight:700;letter-spacing:.04em;margin:0 0 24px">GOHAR ABROYAN</p>${html}</div></body>`;
}

async function deliver(to: string, subject: string, body: string): Promise<{ status: "sent" | "failed" | "not_configured"; error?: string }> {
  if (!integrations().email) return { status: "not_configured", error: "RESEND_API_KEY / EMAIL_FROM" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text: body, html: layout(body) }),
    });
    return res.ok ? { status: "sent" } : { status: "failed", error: `${res.status} ${(await res.text()).slice(0, 300)}` };
  } catch (e) {
    return { status: "failed", error: e instanceof Error ? e.message : "network error" };
  }
}

/** Sends one template. Always records the true outcome and never throws into the calling workflow. */
export async function notify(o: { template: string; to: string | undefined | null; locale: Locale; vars: Record<string, string>; bookingId?: string; secret?: boolean }) {
  if (!o.to) return "not_configured" as const;
  try {
    const rows = await db.select({ locale: translations.locale, data: translations.data, active: emailTemplates.status }).from(emailTemplates)
      .innerJoin(translations, and(eq(translations.entity, "emailTemplates"), eq(translations.entityId, emailTemplates.id)))
      .where(eq(emailTemplates.key, o.template));
    const row = rows.find((r) => r.locale === o.locale) ?? rows[0];
    if (!row || row.active !== "published") return "not_configured" as const;
    const { subject = "", body = "" } = row.data as { subject?: string; body?: string };
    const s = fill(subject, o.vars), b = fill(body, o.vars);
    const r = await deliver(o.to, s, b);
    // Messages carrying a login link are logged without the link.
    const logged = o.secret ? fill(body, { ...o.vars, link: "[link hidden]" }) : b;
    await db.insert(notifications).values({ template: o.template, toEmail: o.to, subject: s, body: logged, status: r.status, error: r.error, bookingId: o.bookingId, sentAt: r.status === "sent" ? new Date() : null });
    return r.status;
  } catch (e) {
    console.error("notify failed", o.template, e instanceof Error ? e.message : e);
    return "failed" as const;
  }
}

export async function resend(id: string) {
  const [n] = await db.select().from(notifications).where(eq(notifications.id, id));
  if (!n || n.status === "sent" || n.body.includes("[link hidden]")) return null;
  const r = await deliver(n.toEmail, n.subject, n.body);
  await db.update(notifications).set({ status: r.status, error: r.error ?? null, sentAt: r.status === "sent" ? new Date() : null }).where(eq(notifications.id, id));
  return r.status;
}