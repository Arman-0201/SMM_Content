import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startIdram, submitBooking, submitLead } from "@/app/actions";
import * as admin from "@/app/admin/actions";
import { POST as idramResult } from "@/app/api/idram/result/route";
import { GET as idramReturn } from "@/app/api/idram/return/route";
import { GET as cron } from "@/app/api/cron/route";
import { db, schema as s } from "@/db";
import { seed } from "@/db/seed";
import { BookingError, changeStatus, createBooking, getSlots, runMaintenance, settlePayment } from "@/lib/booking";
import { idramChecksum } from "@/lib/idram";
import { booking, course, form, PNG, prepare, signIn, user } from "./helpers";
import { head } from "./setup";

const get = async (id: string) => (await db.select().from(s.bookings).where(eq(s.bookings.id, id)))[0];
const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof BookingError ? e.code : String(e)));
const START = new Date(Date.now() + 5 * 864e5);
const send = (data: Record<string, unknown>, files: File[] = []) => { const f = form({ data: JSON.stringify({ locale: "en", name: "Test Client", email: "web@example.test", agree: true, ...data }) }); files.forEach((x) => f.append("files", x)); return f; };
let ip = 1;

beforeAll(async () => { await prepare(); });
beforeEach(async () => { head.set("x-real-ip", `10.1.0.${ip++}`); await signIn(null); });

describe("starting data", () => {
  it("can be applied again without duplicates and contains no invented facts", async () => {
    const before = (await db.select().from(s.services)).length;
    await seed(db);
    expect((await db.select().from(s.services)).length).toBe(before);
    for (const t of [s.testimonials, s.statistics, s.projects, s.courses, s.experiences, s.achievements, s.articles]) expect(await db.select().from(t)).toHaveLength(0);
    expect((await db.select().from(s.services)).every((x) => x.price === null)).toBe(true);
  });
});

describe("calendar conflicts", () => {
  it("lets only one of two simultaneous confirmations take the same time", async () => {
    const [a, b] = [await createBooking(booking({ email: "a@example.test" })), await createBooking(booking({ email: "b@example.test" }))];
    const r = await Promise.all([a, b].map((x) => code(changeStatus(x.id, "approved", { startsAt: START, durationMin: 60 }))));
    expect(r.sort()).toEqual(["conflict", "ok"]);
  });
  it("allows back-to-back times and frees the time after cancellation", async () => {
    const c = await createBooking(booking({ email: "c@example.test" }));
    expect(await code(changeStatus(c.id, "approved", { startsAt: new Date(START.getTime() + 36e5), durationMin: 60 }))).toBe("ok");
    await changeStatus(c.id, "cancelled");
    expect((await get(c.id)).blocksCalendar).toBe(false);
    const d = await createBooking(booking({ email: "d@example.test" }));
    expect(await code(changeStatus(d.id, "approved", { startsAt: new Date(START.getTime() + 36e5), durationMin: 60 }))).toBe("ok");
  });
  it("offers a free slot, then refuses it once it is taken", async () => {
    for (let w = 0; w < 7; w++) await db.insert(s.availabilityRules).values({ status: "published", weekday: w, startTime: "10:00", endTime: "18:00" });
    const [slot] = (await getSlots("consultation", 45)).slice(-1);
    const one = await createBooking(booking({ type: "consultation", startsAt: slot, durationMin: 45, email: "s1@example.test" }));
    expect(one.status).toBe("pending");
    await changeStatus(one.id, "approved");
    expect((await getSlots("consultation", 45)).map(Number)).not.toContain(slot.getTime());
    expect(await code(createBooking(booking({ type: "consultation", startsAt: slot, durationMin: 45, email: "s2@example.test" })))).toBe("slot");
    expect(await code(createBooking(booking({ type: "consultation", startsAt: new Date(slot.getTime() + 60000), durationMin: 45 })))).toBe("slot");
  });
});

describe("group capacity", () => {
  it("gives the last seat to one of two simultaneous approvals", async () => {
    const g = await course({ capacity: 1 });
    const mk = (email: string) => createBooking(booking({ type: "group_course", courseId: g.course.id, cohortId: g.cohort.id, email }));
    const [a, b] = [await mk("g1@example.test"), await mk("g2@example.test")];
    expect((await Promise.all([a, b].map((x) => code(changeStatus(x.id, "approved"))))).sort()).toEqual(["full", "ok"]);
    expect(await code(mk("g3@example.test"))).toBe("full");
  });
  it("refuses a group that belongs to another course", async () => {
    const [x, y] = [await course(), await course()];
    expect(await code(createBooking(booking({ type: "group_course", courseId: x.course.id, cohortId: y.cohort.id })))).toBe("notFound");
  });
});

describe("public forms", () => {
  const service = async (type: string) => (await db.select().from(s.services).where(eq(s.services.bookingType, type)))[0];
  it("stores a Reel request as pending with a private attachment and ignores a price from the browser", async () => {
    const sv = await service("reel");
    const r = await submitBooking(send({ serviceId: sv.id, answers: { option: "both", purpose: "birthday", location: "Artashat" }, priceTotal: 1, status: "confirmed" }, [new File([PNG], "ref.png", { type: "image/png" })]));
    expect(r.ok).toBe(true);
    const [b] = await db.select().from(s.bookings).where(eq(s.bookings.reference, (r as { reference: string }).reference));
    expect(b).toMatchObject({ status: "pending", type: "reel", priceTotal: null });
    const [m] = await db.select().from(s.media).where(eq(s.media.id, (b.answers.files as string[])[0]));
    expect(m.visibility).toBe("private");
  });
  it("reports missing fields and refuses disguised files", async () => {
    const sv = await service("reel");
    expect(await submitBooking(send({ serviceId: sv.id, agree: false, answers: { option: "shooting", purpose: "event" } }))).toMatchObject({ ok: false, error: "form", fields: { agree: "required", location: "required" } });
    expect(await submitBooking(send({ serviceId: sv.id, answers: { option: "editing", purpose: "event" } }, [new File(["<html>"], "x.png")]))).toMatchObject({ ok: false, error: "file" });
  });
  it("saves a brief as a lead, never overwriting an existing customer", async () => {
    const answers = { business_name: "Test LLC", industry: "Food" };
    const first = await submitLead(send({ kind: "brief", email: "same@example.test", answers }));
    const f = (await db.select().from(s.forms).where(eq(s.forms.key, "brief")))[0].fields;
    if (!first.ok) for (const k of Object.keys((first as { fields?: object }).fields ?? {})) { const x = f.find((y) => y.key === k)!; Object.assign(answers, { [k]: x.type === "multiselect" ? [x.options![0].value] : x.options?.[0].value ?? "Test" }); }
    expect(await submitLead(send({ kind: "brief", email: "same@example.test", answers }))).toMatchObject({ ok: true });
    await submitLead(send({ kind: "contact", email: "same@example.test", name: "Impostor", answers: { message: "hi" } }));
    expect((await db.select().from(s.customers).where(eq(s.customers.email, "same@example.test")))[0].name).toBe("Test Client");
  });
  it("silently drops bots and limits repeated requests", async () => {
    const n = (await db.select().from(s.leads)).length;
    expect(await submitLead(send({ kind: "contact", website: "spam", answers: { message: "x" } }))).toEqual({ ok: true });
    expect((await db.select().from(s.leads)).length).toBe(n);
    const all = [];
    for (let i = 0; i < 12; i++) all.push(await submitLead(send({ kind: "contact", answers: { message: "x" } })));
    expect(all.at(-1)).toMatchObject({ ok: false, error: "rate" });
  });
});

describe("payments", () => {
  const priced = async (email: string) => { const b = await createBooking(booking({ email, priceTotal: 100000, deposit: 30000 })); await changeStatus(b.id, "approved"); await changeStatus(b.id, "awaiting_payment"); return b; };
  it("moves through deposit and full payment only by recorded money", async () => {
    const staff = await user("booking_manager", "pay@example.test"); await signIn(staff.id);
    const b = await priced("p1@example.test");
    expect(await admin.bookingStatusAction(b.id, "paid", "")).toMatchObject({ ok: false });
    expect(await admin.recordPaymentAction(b.id, "30000", "T1")).toMatchObject({ ok: true });
    expect((await get(b.id)).status).toBe("partially_paid");
    expect(await admin.recordPaymentAction(b.id, "70000", "T2")).toMatchObject({ ok: true });
    expect((await get(b.id)).status).toBe("paid");
    expect(await admin.recordPaymentAction(b.id, "-5", "")).toMatchObject({ ok: false });
  });
  it("does not accept money for a request that was not approved", async () => {
    await signIn((await user("booking_manager", "pay2@example.test")).id);
    const b = await createBooking(booking({ email: "p2@example.test", priceTotal: 1000 }));
    expect(await admin.recordPaymentAction(b.id, "1000", "")).toMatchObject({ ok: false });
  });
  it("offers no Idram payment without credentials", async () => expect(await startIdram((await priced("p3@example.test")).publicToken)).toEqual({ ok: false }));

  it("marks an Idram payment paid only on a signed confirmation, once", async () => {
    vi.stubEnv("IDRAM_REC_ACCOUNT", "100000114"); vi.stubEnv("IDRAM_SECRET_KEY", "test-secret");
    await db.insert(s.settings).values({ key: "payments", value: { idramEnabled: true } });
    const b = await priced("p4@example.test");
    const start = await startIdram(b.publicToken);
    if (!start.ok) throw new Error("not started");
    expect(start.fields.EDP_AMOUNT).toBe("30000");
    const post = (o: Record<string, string>) => idramResult(new Request("http://x", { method: "POST", body: new URLSearchParams(o) }));
    const common = { EDP_BILL_NO: start.fields.EDP_BILL_NO, EDP_REC_ACCOUNT: "100000114", EDP_AMOUNT: "30000" };
    expect(await (await post({ ...common, EDP_PRECHECK: "YES" })).text()).toBe("OK");
    expect((await post({ ...common, EDP_AMOUNT: "1", EDP_PRECHECK: "YES" })).status).toBe(400);
    const signed = { ...common, EDP_PAYER_ACCOUNT: "1", EDP_TRANS_ID: "TX1", EDP_TRANS_DATE: "01/01/2027" };
    expect((await post({ ...signed, EDP_CHECKSUM: "0".repeat(32) })).status).toBe(400);
    // Coming back to the "success" page is only navigation.
    await idramReturn(new Request(`http://x/?ok=1&EDP_BILL_NO=${common.EDP_BILL_NO}`));
    expect((await get(b.id)).status).toBe("awaiting_payment");
    const ok = { ...signed, EDP_CHECKSUM: idramChecksum(signed, "test-secret") };
    expect((await post(ok)).status).toBe(200); expect((await post(ok)).status).toBe(200);
    expect((await get(b.id)).status).toBe("partially_paid");
    expect(await db.select().from(s.payments).where(and(eq(s.payments.bookingId, b.id), eq(s.payments.status, "paid")))).toHaveLength(1);
    vi.unstubAllEnvs();
  });
  it("does not revive a refunded payment", async () => {
    const b = await priced("p5@example.test");
    const [p] = await db.insert(s.payments).values({ bookingId: b.id, provider: "manual", amount: 1, billNo: "R1", status: "refunded" }).returning();
    expect(await code(settlePayment(p.id, {}))).toBe("transition");
  });
});

describe("messages and maintenance", () => {
  it("records unsent email as not configured instead of claiming success", async () => {
    const b = await createBooking(booking({ email: "m1@example.test" }));
    const r = await changeStatus(b.id, "approved", { message: "See you" });
    expect(r.mail).toBe("not_configured");
    const rows = await db.select().from(s.notifications).where(eq(s.notifications.bookingId, b.id));
    expect(rows.map((x) => x.status)).toEqual(["not_configured", "not_configured"]); expect(rows.some((x) => x.body.includes("See you"))).toBe(true);
  });
  it("sends through the provider and reports its failure truthfully", async () => {
    vi.stubEnv("RESEND_API_KEY", "k"); vi.stubEnv("EMAIL_FROM", "a@example.test");
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response("{}")).mockResolvedValueOnce(new Response("bad domain", { status: 403 }));
    const b = await createBooking(booking({ email: "m2@example.test" }));
    expect((await changeStatus(b.id, "approved")).mail).toBe("failed");
    expect(f).toHaveBeenCalledTimes(2);
    f.mockRestore(); vi.unstubAllEnvs();
  });
  it("expires stale requests and protects the daily job", async () => {
    const b = await createBooking(booking({ email: "old@example.test" }));
    await db.update(s.bookings).set({ createdAt: new Date(Date.now() - 40 * 864e5) }).where(eq(s.bookings.id, b.id));
    expect((await cron(new Request("http://x"))).status).toBe(401);
    expect((await runMaintenance()).expired).toBeGreaterThanOrEqual(1);
    expect((await get(b.id)).status).toBe("expired");
  });
});
