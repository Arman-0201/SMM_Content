import { createHash, timingSafeEqual } from "node:crypto";

/** Idram merchant interface. Amounts are AMD. Field names come from Idram's merchant manual. */
export const IDRAM_URL = "https://banking.idram.am/Payment/GetPayment";
export type IdramConfirm = Record<"EDP_BILL_NO" | "EDP_REC_ACCOUNT" | "EDP_PAYER_ACCOUNT" | "EDP_AMOUNT" | "EDP_TRANS_ID" | "EDP_TRANS_DATE" | "EDP_CHECKSUM", string>;

export function idramChecksum(p: Omit<IdramConfirm, "EDP_CHECKSUM">, secret: string) {
  return createHash("md5").update([p.EDP_REC_ACCOUNT, p.EDP_AMOUNT, secret, p.EDP_BILL_NO, p.EDP_PAYER_ACCOUNT, p.EDP_TRANS_ID, p.EDP_TRANS_DATE].join(":")).digest("hex");
}
export function idramValid(p: IdramConfirm, account: string, secret: string) {
  const a = Buffer.from(idramChecksum(p, secret)), b = Buffer.from((p.EDP_CHECKSUM ?? "").toLowerCase());
  return p.EDP_REC_ACCOUNT === account && a.length === b.length && timingSafeEqual(a, b);
}
export const idramFields = (o: { billNo: string; amount: number; description: string; locale: string }) => ({
  EDP_LANGUAGE: { hy: "AM", ru: "RU", en: "EN" }[o.locale] ?? "EN",
  EDP_REC_ACCOUNT: process.env.IDRAM_REC_ACCOUNT ?? "",
  EDP_DESCRIPTION: o.description,
  EDP_AMOUNT: String(o.amount),
  EDP_BILL_NO: o.billNo,
});