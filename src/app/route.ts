import { redirect } from "next/navigation";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export async function GET() {
  redirect(`/${(await getSettings()).site.defaultLocale}`);
}
