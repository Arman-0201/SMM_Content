import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { getUser } from "@/lib/auth";
import { isUuid } from "@/lib/docs";
import { can } from "@/lib/permissions";
import { studentCanOpen } from "@/lib/portal";
import { serve } from "@/lib/storage";

const INLINE = /^(image|video)\/|^application\/pdf$/;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => new Response("Not found", { status: 404 });
  if (!isUuid(id)) return missing();
  const [m] = await db.select().from(s.media).where(eq(s.media.id, id));
  if (!m) return missing();
  if (m.visibility !== "public") {
    const u = await getUser();
    const staff = (["media.read", "education.read", "bookings.read", "crm.read"] as const).some((p) => can(u, p));
    // 404 rather than 403, so ids of private files cannot be confirmed.
    if (!staff && !(u?.verified && (await studentCanOpen(u.id, id)))) return missing();
  }
  const download = new URL(req.url).searchParams.has("download") || !INLINE.test(m.mime);
  const res = await serve(m, req.headers.get("range"), {
    "Cache-Control": m.visibility === "public" ? "public, max-age=3600, stale-while-revalidate=86400" : "private, no-store",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(m.filename)}`,
  });
  return res ?? missing();
}
