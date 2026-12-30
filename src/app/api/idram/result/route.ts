import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { settlePayment } from "@/lib/booking";
import { idramValid, type IdramConfirm } from "@/lib/idram";

/**
 * Idram RESULT_URL. Called server-to-server twice: a pre-check, then a signed confirmation.
 * Only the signed confirmation can mark a payment as paid.
 */
export async function POST(req: Request) {
  const account = process.env.IDRAM_REC_ACCOUNT, secret = process.env.IDRAM_SECRET_KEY;
  if (!account || !secret) return new Response("Not configured", { status: 503 });
  const p = Object.fromEntries([...(await req.formData()).entries()].map(([k, v]) => [k, String(v)])) as IdramConfirm & { EDP_PRECHECK?: string };
  const [pay] = p.EDP_BILL_NO ? await db.select().from(s.payments).where(eq(s.payments.billNo, p.EDP_BILL_NO)) : [];
  const matches = pay && pay.provider === "idram" && p.EDP_REC_ACCOUNT === account && Math.abs(Number(p.EDP_AMOUNT) - pay.amount) < 0.01;
  if (!matches) return new Response("Bill not found", { status: 400 });
  if (p.EDP_PRECHECK === "YES") return pay.status === "pending" ? new Response("OK") : new Response("Bill is closed", { status: 400 });
  if (!p.EDP_PAYER_ACCOUNT || !p.EDP_TRANS_ID || !idramValid(p, account, secret)) return new Response("Bad checksum", { status: 400 });
  await settlePayment(pay.id, { ref: p.EDP_TRANS_ID });
  return new Response("OK");
}
