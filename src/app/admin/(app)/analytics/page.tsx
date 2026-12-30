import { count, desc, gte, inArray, and } from "drizzle-orm";
import { statusText, Top } from "@/components/admin/bits";
import { db, schema as s } from "@/db";
import { adminPage } from "@/lib/admin";
import { getSettings } from "@/lib/settings";

function Bars({ rows, empty }: { rows: { label: string; n: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return rows.length ? <div className="bars">{rows.map((r) => <div key={r.label}><span>{r.label}</span><i style={{ width: `${(r.n / max) * 100}%` }} /><strong>{r.n}</strong></div>)}</div> : <p className="mute">{empty}</p>;
}
export default async function Analytics() {
  const { a, lang } = await adminPage("analytics.read");
  const month = new Date(new Date().getTime() - 30 * 864e5), e = s.events;
  const [events, views, statuses, st] = await Promise.all([
    db.select({ label: e.name, n: count() }).from(e).where(gte(e.createdAt, month)).groupBy(e.name).orderBy(desc(count())),
    db.select({ label: e.path, n: count() }).from(e).where(and(gte(e.createdAt, month), inArray(e.name, ["course_view", "project_view"]))).groupBy(e.path).orderBy(desc(count())).limit(10),
    db.select({ label: s.bookings.status, n: count() }).from(s.bookings).groupBy(s.bookings.status).orderBy(desc(count())), getSettings(),
  ]);
  const none = a("Nothing here yet");
  return (
    <div className="stack">
      <Top title={a("Analytics")} />
      <section className="panel"><h2>{a("Events (30 days)")}</h2><p className="hint">{a("Counted by this website, only for visitors who agreed to cookies.")}</p><Bars rows={events.map((x) => ({ ...x, label: x.label.replace(/_/g, " ") }))} empty={none} /></section>
      <section className="panel"><h2>{a("Most viewed")}</h2><Bars rows={views} empty={none} /></section>
      <section className="panel"><h2>{a("Requests by status")}</h2><Bars rows={statuses.map((x) => ({ n: x.n, label: statusText(lang, x.label) }))} empty={none} /></section>
      <section className="panel"><h2>{a("External analytics")}</h2><p>Google Analytics 4: {a(st.tracking.ga4Id ? "Connected" : "Not connected")}</p><p>Meta Pixel: {a(st.tracking.metaPixelId ? "Connected" : "Not connected")}</p><p className="hint">{a("Its numbers are shown in the provider's own dashboard, not here.")}</p></section>
    </div>
  );
}
