import { adminPage, mediaIn } from "@/lib/admin";
import { getSettings, type SettingKey, type Settings } from "@/lib/settings";
import { Top } from "./bits";
import { SettingsForm } from "./panels";

const kind = (name: string, v: unknown) =>
  name === "defaultLocale" ? "locale" as const : name === "defaultTheme" ? "theme" as const : name === "portraitId" || name === "ogImageId" ? "media" as const
    : typeof v === "boolean" ? "bool" as const : typeof v === "number" ? "number" as const : typeof v === "object" ? "localized" as const : "text" as const;

export async function SettingsPage({ title, groups }: { title: string; groups: SettingKey[] }) {
  const { a, can } = await adminPage(groups[0] === "seo" ? "seo.read" : "settings.read");
  const st: Settings = await getSettings();
  const media = await mediaIn([st.brand, st.seo]);
  return <div className="stack" style={{ maxWidth: "48rem" }}><Top title={a(title)} />{groups.map((g) => <SettingsForm key={g} group={g} media={media} canWrite={can("settings.write")} value={st[g] as Record<string, unknown>} fields={Object.entries(st[g]).map(([name, v]) => ({ name, kind: kind(name, v) }))} />)}</div>;
}
