import { asc, and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { IdramButton, ReplyForm } from "@/components/site/request-actions";
import { db, schema as s } from "@/db";
import { paidTotal } from "@/lib/booking";
import { amountDue } from "@/lib/booking-rules";
import { integrations } from "@/lib/env";
import { formatAnswer, labelOf } from "@/lib/forms";
import { formatDate, priceLabel, t, tStatus } from "@/lib/i18n";
import { localeOf, type P } from "@/lib/page";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The customer's own view of a request. The unguessable token in the link is the key. */
export default async function RequestPage({ params, searchParams }: P<"token">) {
  const locale = await localeOf(params);
  const { token } = await params;
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.publicToken, token));
  if (!b) notFound();
  const [log, paid, st, q] = await Promise.all([
    db.select().from(s.activity).where(and(eq(s.activity.bookingId, b.id), eq(s.activity.internal, false))).orderBy(asc(s.activity.createdAt)),
    paidTotal(b.id), getSettings(), searchParams,
  ]);
  const due = amountDue(b.priceTotal, b.deposit, paid);
  const money = (n: number) => priceLabel(locale, { priceMode: "fixed", price: n, currency: b.currency }) ?? "0";
  const payable = ["awaiting_payment", "partially_paid"].includes(b.status) && due > 0;
  const idram = integrations().idram && st.payments.idramEnabled && b.currency === "AMD";
  const offline = st.payments.offlineEnabled && st.payments.offlineInstructions[locale];
  return (
    <section className="section"><div className="wrap">
      <div className="head"><div><p className="mute">{b.reference}</p><h1>{b.subject}</h1><p className="lead"><span className="badge" data-testid="status">{tStatus(locale, b.status)}</span></p></div></div>
      {q.paid === "1" && <p className="note" style={{ marginBottom: "2rem" }}>{t(locale, "payReturn")}</p>}
      {q.paid === "0" && <p className="note bad" style={{ marginBottom: "2rem" }}>{t(locale, "payFail")}</p>}
      <div className="split side">
        <div className="stack">
          {b.status === "info_requested" && <ReplyForm locale={locale} token={token} />}
          {payable && <div className="box on"><h2>{t(locale, "payment")}</h2><p className="price">{t(locale, "toPay")}: {money(due)}</p>
            {idram && <IdramButton locale={locale} token={token} />}
            {offline ? <div><p><strong>{t(locale, "payOffline")}</strong></p><p style={{ whiteSpace: "pre-line" }}>{offline}</p><p className="hint">{t(locale, "payOfflineNote")}</p></div> : !idram && <p>{t(locale, "payUnavailable")}</p>}</div>}
          <h2>{t(locale, "history")}</h2>
          <ol className="list">{log.map((a) => <li key={a.id}><div style={{ whiteSpace: "pre-line" }}>{a.kind === "status" ? <strong>{tStatus(locale, a.body)}</strong> : a.body}</div><time className="mute small" dateTime={a.createdAt.toISOString()}>{formatDate(a.createdAt, locale, true)}</time></li>)}</ol>
        </div>
        <aside className="box"><h3>{t(locale, "yourAnswers")}</h3><dl className="dl">
          {b.startsAt && <div><dt>{t(locale, "when")}</dt><dd>{formatDate(b.startsAt, locale, true)}</dd></div>}
          {b.priceTotal != null && <div><dt>{t(locale, "total")}</dt><dd>{money(b.priceTotal)}</dd></div>}
          {paid > 0 && <div><dt>{t(locale, "paidOf")}</dt><dd>{money(paid)}</dd></div>}
          {b.fields.filter((f) => f.type !== "file" && b.answers[f.key] !== undefined).map((f) => <div key={f.key}><dt>{labelOf(f.label, locale, f.key)}</dt><dd>{formatAnswer(f, b.answers[f.key], locale)}</dd></div>)}
        </dl></aside>
      </div>
    </div></section>
  );
}
