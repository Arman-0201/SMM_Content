import { SettingsPage } from "@/components/admin/settings-page";

export default function Page() { return <SettingsPage title="Website settings" groups={["contact", "social", "booking", "payments", "tracking"]} />; }
