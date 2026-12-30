import { desc, eq, inArray, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { tr, type AdminLang } from "@/lib/admin-i18n";
import { formatAnswer, labelOf } from "@/lib/forms";
import type { FormField } from "@/lib/types";
import { statusText } from "./bits";

export async function Answers({ lang, fields, answers }: { lang: AdminLang; fields: FormField[]; answers: Record<string, unknown> }) {
  const ids = fields.filter((f) => f.type === "file").flatMap((f) => (answers[f.key] as string[] | undefined) ?? []);
  const files = ids.length ? await db.select().from(s.media).where(inArray(s.media.id, ids)) : [];
  const shown = fields.filter((f) => f.type !== "file" && answers[f.key] !== undefined);
  return (
    <section className="panel"><h2>{tr(lang, "Answers")}</h2>
      {shown.length ? <dl className="dl">{shown.map((f) => <div key={f.key} style={{ display: "contents" }}><dt>{labelOf(f.label, lang, f.key)}</dt><dd>{f.type === "url" ? <a href={String(answers[f.key])} target="_blank" rel="noopener noreferrer nofollow">{String(answers[f.key])}</a> : formatAnswer(f, answers[f.key], lang)}</dd></div>)}</dl> : <p className="mute">—</p>}
      {files.length > 0 && <div><h3>{tr(lang, "Attached files")}</h3><ul>{files.map((f) => <li key={f.id}><a href={`/media/${f.id}`} target="_blank">{f.filename}</a></li>)}</ul></div>}
    </section>
  );
}
export async function Timeline({ lang, where, when }: { lang: AdminLang; where: SQL; when: (d: Date) => string }) {
  const rows = await db.select({ x: s.activity, name: s.users.name }).from(s.activity).leftJoin(s.users, eq(s.users.id, s.activity.userId)).where(where).orderBy(desc(s.activity.createdAt)).limit(100);
  if (!rows.length) return <p className="mute">{tr(lang, "Nothing here yet")}</p>;
  return <ul className="log">{rows.map(({ x, name }) => <li key={x.id}><p className="pre">{x.kind === "status" ? <strong>{statusText(lang, x.body)}</strong> : x.body}</p><p className="mute small">{when(x.createdAt)} · {x.kind === "message_in" ? tr(lang, "Customer") : name ?? tr(lang, "System")}{x.internal && ` · ${tr(lang, "Not visible to the customer")}`}</p></li>)}</ul>;
}
