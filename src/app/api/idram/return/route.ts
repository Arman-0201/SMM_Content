import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { siteUrl } from "@/lib/env";

/** Idram SUCCESS_URL (?ok=1) and FAIL_URL (?ok=0). Navigation only: it never changes a payment. */
async function back(bill: string | null, ok: boolean) {
  const [r] = bill ? await db.select({ token: s.bookings.publicToken, locale: s.bookings.locale }).from(s.payments).innerJoin(s.bookings, eq(s.bookings.id, s.payments.bookingId)).where(eq(s.payments.billNo, bill)) : [];
  return Response.redirect(r ? `${siteUrl()}/${r.locale}/request/${r.token}?paid=${ok ? 1 : 0}` : siteUrl(), 303);
}
const ok = (req: Request) => new URL(req.url).searchParams.get("ok") === "1";
export const GET = (req: Request) => back(new URL(req.url).searchParams.get("EDP_BILL_NO"), ok(req));
export const POST = async (req: Request) => back(String((await req.formData()).get("EDP_BILL_NO") ?? ""), ok(req));
