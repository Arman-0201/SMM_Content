import { and, desc, ilike } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { like } from "@/lib/admin";
import { getUser } from "@/lib/auth";
import { isUuid, mediaUsage } from "@/lib/docs";
import { can } from "@/lib/permissions";

export async function GET(req: Request) {
  const u = await getUser();
  if (!can(u, "media.read") && !can(u, "content.read") && !can(u, "education.read")) return new Response("Not found", { status: 404 });
  const p = new URL(req.url).searchParams;
  const usage = p.get("usage");
  if (usage) return Response.json(isUuid(usage) ? await mediaUsage(usage) : []);
  const accept = p.get("accept"), q = p.get("q"), m = s.media;
  return Response.json(await db.select({ id: m.id, filename: m.filename, mime: m.mime }).from(m)
    .where(and(accept === "image" || accept === "video" ? ilike(m.mime, `${accept}/%`) : undefined, q ? ilike(m.filename, like(q)) : undefined)).orderBy(desc(m.createdAt)).limit(60));
}
