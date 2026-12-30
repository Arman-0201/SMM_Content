import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { amountDue, canMove, computeSlots, grantsAccess, manualMoves, paymentStatus } from "@/lib/booking-rules";
import { checkFile, FileRejected } from "@/lib/file-types";
import { validateAnswers } from "@/lib/forms";
import { chipDate, formatDate, MESSAGES, priceLabel } from "@/lib/i18n";
import { idramChecksum, idramValid } from "@/lib/idram";
import { can, DEFAULT_ROLES } from "@/lib/permissions";
import { cleanHtml, safeUrl } from "@/lib/sanitize";
import { cleanSections } from "@/lib/sections";
import { slugify } from "@/lib/slug";
import { dateKey, fromLocalInput, toLocalInput, zoned } from "@/lib/time";
import { BOOKING_STATUSES, type FormField } from "@/lib/types";
import { PNG } from "./helpers";

describe("forms", () => {
  const fields: FormField[] = [
    { key: "option", type: "select", label: {}, required: true, options: [{ value: "shooting", label: {} }, { value: "editing", label: {} }] },
    { key: "location", type: "text", label: {}, required: true, showIf: { field: "option", in: ["shooting"] } },
    { key: "link", type: "url", label: {} }, { key: "off", type: "text", label: {}, required: true, enabled: false },
  ];
  it("requires a conditional field only when it is shown", () => {
    expect(validateAnswers(fields, { option: "shooting" }).errors).toEqual({ location: "required" });
    expect(validateAnswers(fields, { option: "editing" }).errors).toEqual({});
  });
  it("drops hidden and unknown answers", () => expect(validateAnswers(fields, { option: "editing", location: "x", price: 1 }).answers).toEqual({ option: "editing" }));
  it("rejects values outside the options and unsafe links", () => {
    expect(validateAnswers(fields, { option: "free" }).errors.option).toBe("invalid");
    expect(validateAnswers(fields, { option: "editing", link: "javascript:alert(1)" }).errors.link).toBe("invalid");
  });
  it("rejects objects where text is expected", () => expect(validateAnswers(fields, { option: { a: 1 } }).errors.option).toBe("invalid"));
});

describe("booking states", () => {
  it("never reaches confirmed straight from a request", () => { expect(canMove("pending", "confirmed")).toBe(false); expect(canMove("pending", "paid")).toBe(false); });
  it("offers no manual move to a paid state, from any status", () => {
    for (const status of BOOKING_STATUSES) expect(manualMoves({ status, priceTotal: 100, startsAt: null }).filter((x) => x === "paid" || x === "partially_paid")).toEqual([]);
  });
  it("asks for payment only when there is a price", () => {
    expect(manualMoves({ status: "approved", priceTotal: null, startsAt: null })).not.toContain("awaiting_payment");
    expect(manualMoves({ status: "approved", priceTotal: 5000, startsAt: null })).toContain("awaiting_payment");
  });
  it("opens materials only for paid, confirmed and completed", () => expect(BOOKING_STATUSES.filter(grantsAccess)).toEqual(["paid", "confirmed", "completed"]));
  it("derives payment state from money received", () => {
    expect(paymentStatus(100, 0)).toBeNull(); expect(paymentStatus(100, 40)).toBe("partially_paid"); expect(paymentStatus(100, 100)).toBe("paid"); expect(paymentStatus(null, 40)).toBe("partially_paid");
  });
  it("asks for the deposit first, then the rest", () => { expect(amountDue(100, 30, 0)).toBe(30); expect(amountDue(100, 30, 30)).toBe(70); expect(amountDue(100, 30, 100)).toBe(0); });
});

describe("slots", () => {
  // 2027-03-01 is a Monday. 08:00 in Yerevan.
  const base = { type: "consultation" as const, durationMin: 60, days: 0, now: new Date("2027-03-01T04:00:00Z"), tz: "Asia/Yerevan", noticeHours: 0, bufferMin: 0, exceptions: [], busy: [], rules: [{ weekday: 1, startTime: "10:00", endTime: "13:00", bookingType: null }] };
  const at = (o: Partial<Parameters<typeof computeSlots>[0]>) => computeSlots({ ...base, ...o }).map((d) => d.toISOString().slice(11, 16));
  it("uses Yerevan time", () => expect(at({})).toEqual(["06:00", "07:00", "08:00"]));
  it("skips busy time including the buffer", () => {
    const busy = [{ start: new Date("2027-03-01T07:00:00Z"), end: new Date("2027-03-01T08:00:00Z") }];
    expect(at({ busy })).toEqual(["06:00", "08:00"]);
    expect(at({ busy, bufferMin: 15 })).toEqual([]);
  });
  it("respects notice, days off and special hours", () => {
    expect(at({ noticeHours: 3 })).toEqual(["07:00", "08:00"]);
    expect(at({ exceptions: [{ date: "2027-03-01", closed: true, startTime: null, endTime: null }] })).toEqual([]);
    expect(at({ exceptions: [{ date: "2027-03-01", closed: false, startTime: "15:00", endTime: "16:00" }] })).toEqual(["11:00"]);
  });
  it("lets hours for one booking type replace the general ones", () => {
    const rules = [...base.rules, { weekday: 1, startTime: "18:00", endTime: "19:00", bookingType: "consultation" }];
    expect(at({ rules })).toEqual(["14:00"]);
    expect(at({ rules, type: "individual_lesson" })).toHaveLength(3);
  });
  it("converts local time both ways, also over a daylight-saving change", () => {
    expect(toLocalInput(fromLocalInput("2027-03-01T10:30", "Asia/Yerevan"), "Asia/Yerevan")).toBe("2027-03-01T10:30");
    expect(zoned("2027-03-28", "12:00", "Europe/Berlin").toISOString()).toBe("2027-03-28T10:00:00.000Z");
    expect(dateKey(new Date("2027-03-01T21:00:00Z"), "Asia/Yerevan")).toBe("2027-03-02");
  });
});

describe("untrusted input", () => {
  it("strips scripts, handlers and foreign frames", () => {
    const out = cleanHtml(`<p onclick="x()">ok</p><script>x()</script><a href="javascript:x()">a</a><img src=x onerror=x()><iframe src="https://evil.test"></iframe><iframe src="https://player.vimeo.com/video/1"></iframe><svg onload=x()>`);
    expect(out).toContain("<p>ok</p>"); expect(out).toContain("player.vimeo.com");
    for (const bad of ["script", "onclick", "onerror", "javascript:", "evil.test", "svg"]) expect(out).not.toContain(bad);
  });
  it("accepts only safe link targets", () => {
    for (const bad of ["javascript:alert(1)", "//evil.test", "data:text/html,x", " javascript:x"]) expect(safeUrl(bad)).toBeUndefined();
    expect(safeUrl("/services")).toBe("/services");
  });
  it("rejects unknown section types and unsafe section links", () => {
    expect(() => cleanSections([{ id: "a", type: "script", enabled: true, text: {} }])).toThrow();
    expect(() => cleanSections([{ id: "a", type: "hero", enabled: true, ctaHref: "javascript:x", text: {} }])).toThrow();
    expect(cleanSections([{ id: "a", type: "rich_text", enabled: true, text: { en: { html: "<script>x</script><p>y</p>" } } }])[0].text.en?.html).toBe("<p>y</p>");
  });
  it("checks files by content, type and size", () => {
    expect(checkFile("a.PNG", "", PNG, PNG.length, 4).mime).toBe("image/png");
    expect(() => checkFile("a.jpg", "image/jpeg", PNG, PNG.length, 4)).toThrow(FileRejected);
    expect(() => checkFile("a.svg", "image/svg+xml", Buffer.from("<svg xmlns='x'></svg>"), 20, 4)).toThrow(FileRejected);
    expect(() => checkFile("a.png", "", PNG, 5 * 1024 * 1024, 4)).toThrow(FileRejected);
    expect(() => checkFile("constructor", "", PNG, 10, 4)).toThrow(FileRejected);
  });
});

describe("permissions", () => {
  const as = (key: string) => ({ roleKey: key, permissions: DEFAULT_ROLES.find((r) => r.key === key)!.permissions });
  it("separates the roles", () => {
    expect(can(as("super_admin"), "users.write")).toBe(true); expect(can(as("admin"), "users.write")).toBe(false);
    expect(can(as("content_manager"), "content.write")).toBe(true); expect(can(as("content_manager"), "crm.read")).toBe(false);
    expect(can(as("booking_manager"), "payments.write")).toBe(true); expect(can(as("booking_manager"), "content.write")).toBe(false);
    expect(can(as("education_manager"), "education.write")).toBe(true); expect(can(as("education_manager"), "payments.read")).toBe(false);
  });
  it("gives a student nothing, whatever the row says", () => expect(can({ roleKey: "student", permissions: ["users.write"] }, "users.write")).toBe(false));
});

describe("Idram signature", () => {
  const p = { EDP_REC_ACCOUNT: "100000114", EDP_AMOUNT: "1900", EDP_BILL_NO: "1806", EDP_PAYER_ACCOUNT: "100000122", EDP_TRANS_ID: "123", EDP_TRANS_DATE: "01/01/2027" };
  const good = { ...p, EDP_CHECKSUM: idramChecksum(p, "secret") };
  it("accepts a correct signature in either case", () => { expect(idramValid(good, "100000114", "secret")).toBe(true); expect(idramValid({ ...good, EDP_CHECKSUM: good.EDP_CHECKSUM.toUpperCase() }, "100000114", "secret")).toBe(true); });
  it("rejects a changed amount, a wrong secret and another account", () => {
    expect(idramValid({ ...good, EDP_AMOUNT: "1" }, "100000114", "secret")).toBe(false); expect(idramValid(good, "100000114", "other")).toBe(false);
    expect(idramValid(good, "999", "secret")).toBe(false); expect(idramValid({ ...good, EDP_CHECKSUM: "" }, "100000114", "secret")).toBe(false);
  });
});

describe("text", () => {
  it("makes readable addresses from all three scripts", () => { expect(slugify("Ուսուցում SMM")).toBe("usucum-smm"); expect(slugify("Создание Reels")).toBe("sozdanie-reels"); expect(slugify("Reel making!")).toBe("reel-making"); });
  it("shows a price only when there is one", () => {
    expect(priceLabel("en", { priceMode: "quote", price: null, currency: "AMD" })).toBe("Price on request"); expect(priceLabel("en", { priceMode: "hidden", price: 5, currency: "AMD" })).toBeNull();
    expect(priceLabel("en", { priceMode: "from", price: 50000, currency: "AMD" })).toMatch(/^From 50\s000 ֏$/);
  });
  it("writes Armenian dates without relying on the browser", () => { expect(formatDate(new Date("2027-01-01T06:30:00Z"), "hy", true)).toBe("1 հունվարի, 2027, 10:30"); expect(chipDate("2027-01-01", "hy")).toBe("ուրբ, 1 հնվ"); expect(new Set(["01", "06", "07"].map((m) => chipDate(`2027-${m}-01`, "hy").split(" ").pop())).size).toBe(3); });
  it("has every interface string in the right alphabet for each language", () => {
    for (const [k, [hy, ru, en]] of Object.entries(MESSAGES)) {
      expect(en, k).not.toMatch(/[\u0400-\u052f\u0530-\u058f]/); expect(ru, k).not.toMatch(/[\u0530-\u058f]/); expect(hy, k).not.toMatch(/[\u0400-\u052f]/);
      expect(hy, k).toMatch(/[\u0530-\u058f]/); expect(ru, k).toMatch(/[\u0400-\u052f]/);
    }
  });
  it("never mixes alphabets inside one word of the starting content", () => {
    const bad: string[] = [];
    for (const f of ["src/db/seed.ts", "src/lib/i18n.ts", "src/lib/admin-i18n.ts"])
      for (const w of readFileSync(f, "utf8").replace(/\\n/g, " ").match(/[\p{L}]+/gu) ?? [])
        if ([/[a-z]/i, /[\u0400-\u052f]/, /[\u0530-\u058f]/].filter((x) => x.test(w)).length > 1) bad.push(`${f}: ${w}`);
    expect(bad).toEqual([]);
  });
});
