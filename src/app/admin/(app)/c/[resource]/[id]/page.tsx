import Link from "next/link";
import { notFound } from "next/navigation";
import { Top } from "@/components/admin/bits";
import { DocEditor } from "@/components/admin/editor";
import { adminPage, mediaIn } from "@/lib/admin";
import { getDoc, isUuid, relationOptions } from "@/lib/docs";
import { RESOURCES, type Field } from "@/lib/resources";
import { toLocalInput, TZ } from "@/lib/time";

const DEFAULTS: Record<string, unknown> = { priceMode: "quote", currency: "AMD", delivery: "both", enrollmentOpen: true, available: true, capacity: 10, durationMin: null, closed: true, downloadable: true, location: null, permanent: true, authorName: "Gohar Abroyan", signatory: "Gohar Abroyan", bookingType: "smm_service", minAttendance: 0 };
const forInput = (f: Field, v: unknown) => (v instanceof Date ? (f.type === "date" ? v.toISOString().slice(0, 10) : toLocalInput(v, TZ)) : v === undefined ? null : v);

export default async function Edit({ params }: { params: Promise<{ resource: string; id: string }> }) {
  const { resource: key, id } = await params;
  const r = Object.hasOwn(RESOURCES, key) ? RESOURCES[key] : null;
  if (!r || (id !== "new" && !isUuid(id)) || (id === "new" && r.noCreate)) notFound();
  const { a, can } = await adminPage(`${r.module}.read`);
  const [doc, options] = await Promise.all([id === "new" ? null : getDoc(r, id), relationOptions(r)]);
  if (id !== "new" && !doc) notFound();
  const own = r.fields.filter((f) => !f.t);
  const values = Object.fromEntries(own.map((f) => [f.name, doc ? forInput(f, doc.row[f.name]) : r.key === "availabilityRules" && f.name === "bookingType" ? null : f.name === "location" && f.type === "select" ? "header" : (DEFAULTS[f.name] ?? null)]));
  return (
    <>
      <Top title={doc ? String(doc.row[r.title] ?? doc.tr.hy?.data.title ?? doc.tr.ru?.data.title ?? doc.tr.en?.data.title ?? a(r.label)) : `${a(r.label)}: ${a("Add new")}`}><Link className="btn" href={`/admin/c/${key}`}>{a("Back")}</Link></Top>
      <DocEditor key={id} canWrite={can(`${r.module}.write`)} options={options} media={await mediaIn([values, doc?.tr])}
        meta={{ key, label: r.label, slug: Boolean(r.slug), path: r.path, fields: r.fields, noCreate: r.noCreate }} doc={{ id: doc ? id : null, status: String(doc?.row.status ?? "draft"), values, tr: doc?.tr ?? {} }} />
    </>
  );
}
