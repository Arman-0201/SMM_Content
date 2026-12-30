import { getSlots } from "@/lib/booking";
import { usesSlots } from "@/lib/booking-rules";
import { and, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { isUuid } from "@/lib/docs";
import type { BookingType } from "@/lib/types";

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!isUuid(id)) return Response.json({ slots: [] });
  const [service] = await db.select({ type: s.services.bookingType, min: s.services.durationMin }).from(s.services).where(and(eq(s.services.id, id), eq(s.services.status, "published")));
  const [course] = service ? [] : await db.select({ type: s.courses.kind, min: s.courses.durationMin }).from(s.courses).where(and(eq(s.courses.id, id), eq(s.courses.status, "published")));
  const x = service ?? course;
  const slots = x && usesSlots(x.type) ? await getSlots(x.type as BookingType, x.min) : [];
  return Response.json({ slots }, { headers: { "Cache-Control": "no-store" } });
}
