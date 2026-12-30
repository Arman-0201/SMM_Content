import { db, schema as s } from "@/db";
import { clientKey, hit } from "@/lib/rate-limit";
import { getSettings } from "@/lib/settings";
import { isLocale } from "@/lib/types";

/** Counts named events. No visitor identifier is stored; the browser only calls this after consent. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204 });
  try {
    const b = (await req.json()) as { name?: unknown; path?: unknown; locale?: unknown };
    if (typeof b.name !== "string" || !/^[a-z_]{3,40}$/.test(b.name) || typeof b.path !== "string") return done;
    if (!(await getSettings()).tracking.internal || !(await hit(`track:${await clientKey()}`, 300, 3600))) return done;
    await db.insert(s.events).values({ name: b.name, path: b.path.split("?")[0].replace(/\/request\/.+/, "/request").slice(0, 200), locale: isLocale(b.locale) ? b.locale : null });
  } catch { /* a malformed beacon is simply not counted */ }
  return done;
}
