import { Table, Top } from "@/components/admin/bits";
import { adminPage } from "@/lib/admin";
import { integrations } from "@/lib/env";

export default async function Integrations() {
  const { a, lang } = await adminPage("settings.read");
  const e = integrations();
  const rows: [string, boolean, string, string?][] = [
    ["Database", e.database === "postgres", "DATABASE_URL", "PGlite"], ["File storage", e.storage === "blob", "BLOB_READ_WRITE_TOKEN", ".data/uploads"], ["Email delivery", e.email, "RESEND_API_KEY, EMAIL_FROM"],
    ["New request alerts", e.adminEmail, "ADMIN_NOTIFY_EMAIL"], ["Idram payments", e.idram, "IDRAM_REC_ACCOUNT, IDRAM_SECRET_KEY"], ["Daily tasks (reminders)", e.cron, "CRON_SECRET"], ["Website address", e.siteUrl, "SITE_URL"],
  ];
  return (
    <div className="stack"><Top title={a("Integrations")} /><p className="hint">{a("Set in the hosting environment, never here:")} environment variables</p>
      <Table lang={lang} head={["Name", "Status", "Key"]} rows={rows.map(([n, ok, k, local]) => ({ key: n, cells: [<strong key="n">{a(n)}</strong>, <span key="s" className={`tag ${ok ? "good" : "warn"}`}>{ok ? a("Connected") : local ? `${a("Local, for development")} (${local})` : a("Not connected")}</span>, <code key="k">{k}</code>] }))} /></div>
  );
}
