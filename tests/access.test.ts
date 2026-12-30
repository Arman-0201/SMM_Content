import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { forgotAction, loginAction, registerAction, resetAction, verifyAction } from "@/app/actions";
import * as admin from "@/app/admin/actions";
import { GET as adminMedia } from "@/app/api/admin/media/route";
import { GET as certificateFile } from "@/app/api/certificates/[code]/route";
import { GET as exportCsv } from "@/app/api/export/[kind]/route";
import { GET as mediaFile } from "@/app/media/[id]/route";
import { db, schema as s } from "@/db";
import { issueToken, getUser } from "@/lib/auth";
import { changeStatus, createBooking } from "@/lib/booking";
import { getArticles, getMedia, getPage, getServices } from "@/lib/content";
import { myCertificates, myEnrollment, myEnrollments, myRequests, studentCanOpen } from "@/lib/portal";
import { RESOURCES } from "@/lib/resources";
import type { DocInput } from "@/lib/docs";
import { booking, course, form, PASSWORD, PNG, prepare, redirected, signIn, user } from "./helpers";
import { head, jar } from "./setup";

type U = Awaited<ReturnType<typeof user>>;
let boss: U, content: U, bookings: U, education: U;
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const read = (id: string) => mediaFile(new Request("http://x/media"), params({ id }));
let ip = 1;

beforeAll(async () => {
  await prepare();
  boss = await user("super_admin", "boss@example.test"); content = await user("content_manager", "content@example.test");
  bookings = await user("booking_manager", "book@example.test"); education = await user("education_manager", "edu@example.test");
});
beforeEach(async () => { head.set("x-real-ip", `10.2.0.${ip++}`); await signIn(null); });

const upload = async (o: Record<string, string> = {}, file = new File([PNG], "pic.png")) => {
  const r = await admin.uploadMediaAction(form({ ...o, file }));
  if (!r.ok) throw new Error(r.error);
  return r.data![0].id;
};

describe("accounts", () => {
  it("logs staff into the admin and students into the portal", async () => {
    expect(await redirected(loginAction({ ok: false }, form({ email: boss.email, password: PASSWORD })))).toBe("/admin");
    const st = await user("student", "st0@example.test");
    expect(await redirected(loginAction({ ok: false }, form({ email: st.email, password: PASSWORD, locale: "ru" })))).toBe("/ru/portal");
    expect(jar.get("ga_session")).toBeTruthy();
    expect((await db.select().from(s.sessions)).some((x) => x.tokenHash === jar.get("ga_session"))).toBe(false);
  });
  it("blocks guessing after a few attempts, even with the right password", async () => {
    const u = await user("student", "guess@example.test");
    for (let i = 0; i < 8; i++) expect(await loginAction({ ok: false }, form({ email: u.email, password: "wrong" }))).toMatchObject({ error: "badLogin" });
    expect(await loginAction({ ok: false }, form({ email: u.email, password: PASSWORD }))).toMatchObject({ error: "rate" });
  });
  it("answers the same for a new and a taken address", async () => {
    const reg = (email: string) => registerAction({ ok: false }, form({ name: "Student", email, password: "long enough pw", locale: "en" }));
    expect(await reg("fresh@example.test")).toEqual(await reg(boss.email));
    const [u] = await db.select({ role: s.roles.key, v: s.users.emailVerifiedAt }).from(s.users).innerJoin(s.roles, eq(s.roles.id, s.users.roleId)).where(eq(s.users.email, "fresh@example.test"));
    expect(u).toEqual({ role: "student", v: null });
  });
  it("verifies an address only for the person who opened the account", async () => {
    const u = await user("student", "victim@example.test", { verified: false });
    const token = await issueToken(u.id, "verify", 1);
    expect(await verifyAction({ ok: false }, form({ token, password: "not the password" }))).toMatchObject({ error: "badLogin" });
    expect(await verifyAction({ ok: false }, form({ token, password: PASSWORD }))).toMatchObject({ ok: true });
    expect(await verifyAction({ ok: false }, form({ token, password: PASSWORD }))).toMatchObject({ error: "badLink" });
  });
  it("uses a reset link once and ends old sessions", async () => {
    const u = await user("student", "reset@example.test");
    await signIn(u.id); expect((await getUser())?.id).toBe(u.id);
    const token = await issueToken(u.id, "reset", 1);
    expect(await resetAction({ ok: false }, form({ token, password: "a brand new one" }))).toMatchObject({ ok: true });
    expect(await getUser()).toBeNull();
    expect(await resetAction({ ok: false }, form({ token, password: "another new one" }))).toMatchObject({ error: "badLink" });
  });
  it("says that email is off instead of pretending to send", async () => expect(await forgotAction({ ok: false }, form({ email: boss.email }))).toMatchObject({ ok: false, error: "emailOff" }));
});

describe("staff permissions on the server", () => {
  const nav = (): DocInput => ({ id: null, status: "draft", values: { name: "x" }, tr: {} });
  it("refuses visitors and students everywhere", async () => {
    const st = await user("student", "st1@example.test");
    for (const id of [null, st.id]) {
      await signIn(id);
      for (const key of Object.keys(RESOURCES)) expect(await admin.saveDocAction(key, nav()), key).toMatchObject({ ok: false, error: "You do not have permission to do this." });
      expect(await admin.saveSettingsAction("brand", { name: "X" })).toMatchObject({ ok: false });
      expect(await admin.uploadMediaAction(form({ file: new File([PNG], "a.png") }))).toMatchObject({ ok: false });
      expect((await adminMedia(new Request("http://x/"))).status).toBe(404);
      for (const kind of ["customers", "leads", "bookings"]) expect((await exportCsv(new Request("http://x"), params({ kind }))).status).toBe(404);
    }
  });
  it("keeps each role inside its own area", async () => {
    const b = await createBooking(booking());
    await signIn(content.id);
    expect(await admin.bookingStatusAction(b.id, "approved", "")).toMatchObject({ ok: false });
    expect(await admin.saveUserAction(null, { name: "x", email: "x@example.test", roleId: boss.roleId, password: "", disabled: false, verified: true })).toMatchObject({ ok: false });
    await signIn(bookings.id);
    expect(await admin.saveDocAction("services", nav())).toMatchObject({ ok: false });
    expect(await admin.bookingStatusAction(b.id, "under_review", "")).toMatchObject({ ok: true });
    await signIn(education.id);
    expect(await admin.recordPaymentAction(b.id, "100", "")).toMatchObject({ ok: false });
    expect(await admin.inviteLinkAction(boss.id)).toMatchObject({ ok: false });
    expect(await admin.saveUserAction(boss.id, { name: "x", email: boss.email, roleId: (await user("student", "tmp@example.test")).roleId, password: "", disabled: true, verified: true })).toMatchObject({ ok: false });
  });
  it("always keeps one active Super Admin", async () => {
    await signIn(boss.id);
    expect(await admin.saveUserAction(boss.id, { name: "B", email: boss.email, roleId: boss.roleId, password: "", disabled: true, verified: true })).toMatchObject({ ok: false, error: "At least one active Super Admin is required" });
  });
  it("records who did what", async () => {
    await signIn(boss.id); await admin.saveSettingsAction("contact", { email: "hello@example.test", phone: "", location: {} });
    expect((await db.select().from(s.auditLogs).where(eq(s.auditLogs.entity, "settings"))).some((x) => x.userId === boss.id)).toBe(true);
  });
  it("exports without spreadsheet formulas", async () => {
    await createBooking(booking({ email: "csv@example.test", customer: { name: "=HYPERLINK(1)", email: "csv@example.test", locale: "en" } }));
    await signIn(bookings.id);
    expect(await (await exportCsv(new Request("http://x"), params({ kind: "customers" }))).text()).toContain(`"'=HYPERLINK(1)"`);
  });
});

describe("student isolation", () => {
  it("opens lessons, files, requests and certificates only to their own student", async () => {
    const [a, b] = [await user("student", "anna@example.test"), await user("student", "boris@example.test")];
    const [x, y] = [await course({ title: "Course X" }), await course({ title: "Course Y" })];
    await signIn(education.id);
    const file = await upload({ private: "1" }, new File([PNG], "handout.png"));
    await db.insert(s.materials).values({ status: "published", courseId: x.course.id, mediaId: file });
    const other = await db.insert(s.cohorts).values({ status: "published", courseId: x.course.id, name: "Group B", capacity: 5 }).returning();
    const groupFile = await upload({ private: "1" }, new File([PNG], "group-b.png"));
    await db.insert(s.materials).values({ status: "published", courseId: x.course.id, cohortId: other[0].id, mediaId: groupFile });

    const mk = (g: typeof x, u: U) => createBooking(booking({ type: "group_course", courseId: g.course.id, cohortId: g.cohort.id, email: u.email, customer: { name: u.name, email: u.email, locale: "en", userId: u.id } }));
    const [ba, bb] = [await mk(x, a), await mk(y, b)];
    const open = async (u: U, id: string) => { await signIn(u.id); return (await read(id)).status; };
    expect(await open(a, file)).toBe(404); // not approved yet
    await changeStatus(ba.id, "approved"); expect(await open(a, file)).toBe(404); // approved, not confirmed
    await changeStatus(ba.id, "confirmed"); await changeStatus(bb.id, "approved"); await changeStatus(bb.id, "confirmed");
    expect(await open(a, file)).toBe(200); expect(await open(b, file)).toBe(404);
    expect(await open(a, groupFile)).toBe(404); // another group of the same course
    await signIn(null); expect((await read(file)).status).toBe(404);

    const mine = await myEnrollments(a.id);
    expect(mine).toHaveLength(1); expect(await myEnrollment(b.id, mine[0].e.id)).toBeNull(); expect((await myRequests(b.id)).map((r) => r.b.id)).toEqual([bb.id]);

    await signIn(education.id);
    expect(await admin.issueCertificateAction(mine[0].e.id, "", "hy")).toMatchObject({ ok: false }); // not completed
    await changeStatus(ba.id, "completed");
    const c = await admin.issueCertificateAction(mine[0].e.id, "", "hy");
    if (!c.ok) throw new Error(c.error);
    expect(await admin.issueCertificateAction(mine[0].e.id, "", "hy")).toMatchObject({ ok: false }); // already issued
    expect(await myCertificates(b.id)).toHaveLength(0);
    const [cert] = await myCertificates(a.id);
    const res = await certificateFile(new Request("http://x"), params({ code: cert.c.code }));
    const pdf = await res.arrayBuffer();
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
    expect(pdf.byteLength).toBeGreaterThan(300_000); // whole fonts: subsets printed certificates with missing letters
    await admin.revokeCertificateAction(cert.c.id, "test");
    expect((await certificateFile(new Request("http://x"), params({ code: cert.c.code }))).status).toBe(404);

    await db.update(s.users).set({ emailVerifiedAt: null }).where(eq(s.users.id, a.id));
    expect(await open(a, file)).toBe(404);
    await changeStatus(bb.id, "cancelled"); expect(await studentCanOpen(b.id, file)).toBe(false);
  });
  it("creates the account on confirmation and never logs the invite link", async () => {
    const g = await course();
    const b = await createBooking(booking({ type: "group_course", courseId: g.course.id, cohortId: g.cohort.id, email: "newbie@example.test" }));
    await changeStatus(b.id, "approved");
    const { invite } = await changeStatus(b.id, "confirmed");
    const token = new URL(invite!).searchParams.get("token")!;
    const mails = await db.select().from(s.notifications).where(eq(s.notifications.bookingId, b.id));
    expect(mails.some((m) => m.template === "student_invite")).toBe(true); expect(JSON.stringify(mails)).not.toContain(token);
    expect(await resetAction({ ok: false }, form({ token, password: "student password" }))).toMatchObject({ ok: true });
    const [u] = await db.select().from(s.users).where(eq(s.users.email, "newbie@example.test"));
    expect(await myEnrollments(u.id)).toHaveLength(1);
  });
});

describe("content management", () => {
  const doc = (status: string, tr: DocInput["tr"], values: Record<string, unknown> = {}): DocInput => ({ id: null, status, values: { authorName: "Gohar Abroyan", ...values }, tr });
  it("publishes per language and hides what is not translated", async () => {
    await signIn(content.id);
    const r = await admin.saveDocAction("articles", doc("published", { en: { status: "published", data: { title: "First", content: "<p>Hi</p><script>x</script>" } }, ru: { status: "draft", data: { title: "Первая" } } }));
    expect(r).toMatchObject({ ok: true });
    const [a] = await getArticles("en");
    expect(a.t.content).toBe("<p>Hi</p>"); expect(a.slug).toBe("first");
    expect(await getArticles("ru")).toHaveLength(0); expect(await getArticles("hy")).toHaveLength(0);
  });
  it("keeps drafts and scheduled articles private and addresses unique", async () => {
    await signIn(content.id);
    const same = { en: { status: "published", data: { title: "First" } } };
    await admin.saveDocAction("articles", doc("draft", same));
    await admin.saveDocAction("articles", doc("published", same, { publishAt: "2090-01-01T10:00" }));
    expect(await getArticles("en")).toHaveLength(1);
    const slugs = (await db.select().from(s.translations).where(eq(s.translations.entity, "articles"))).filter((x) => x.locale === "en").map((x) => x.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
  it("shows page edits only after publishing", async () => {
    await signIn(content.id);
    const [p] = await db.select().from(s.pages).where(eq(s.pages.key, "about"));
    const sections = [{ id: "one", type: "cta", enabled: true, text: { en: { heading: "New heading" } } }];
    const tr = { en: { status: "published", data: { title: "About" } } };
    expect(await admin.savePageAction(p.id, { key: "about", sections, tr, publish: false })).toMatchObject({ ok: true });
    expect(JSON.stringify(await getPage("about", "en"))).not.toContain("New heading");
    await admin.savePageAction(p.id, { key: "about", sections, tr, publish: true });
    expect(JSON.stringify(await getPage("about", "en"))).toContain("New heading");
    expect(await admin.deletePageAction(p.id)).toMatchObject({ ok: false });
    expect(await admin.savePageAction(null, { key: "portal", sections: [], tr, publish: false })).toMatchObject({ ok: false });
  });
  it("edits, hides and restores a service; removes only what is unused", async () => {
    await signIn(content.id);
    const list = await getServices("en");
    await admin.setDocStatusAction("services", [list[0].id], "draft");
    expect((await getServices("en")).length).toBe(list.length - 1);
    await admin.setDocStatusAction("services", [list[0].id], "published");
    const pic = await upload();
    await db.update(s.services).set({ coverId: pic }).where(eq(s.services.id, list[0].id));
    expect(await admin.deleteMediaAction(pic)).toMatchObject({ ok: false });
    await db.update(s.services).set({ coverId: null }).where(eq(s.services.id, list[0].id));
    expect(await admin.deleteMediaAction(pic)).toMatchObject({ ok: true });
  });
  it("makes a file private when it becomes a learning material", async () => {
    const g = await course();
    await signIn(education.id);
    const f = await upload();
    expect(Object.keys(await getMedia(f))).toEqual([f]);
    expect(await admin.saveDocAction("materials", { id: null, status: "published", values: { courseId: g.course.id, mediaId: f, downloadable: true }, tr: { en: { status: "published", data: { title: "PDF" } } } })).toMatchObject({ ok: true });
    expect(await getMedia(f)).toEqual({});
    await signIn(null); expect((await read(f)).status).toBe(404);
  });
  it("supports partial file reads, as video players need", async () => {
    await signIn(content.id); const f = await upload();
    const res = await mediaFile(new Request("http://x", { headers: { range: "bytes=0-3" } }), params({ id: f }));
    expect(res.status).toBe(206); expect((await res.arrayBuffer()).byteLength).toBe(4);
  });
  it("requires a source for a published number", async () => {
    await signIn(content.id);
    expect(await admin.saveDocAction("statistics", { id: null, status: "published", values: { value: "99" }, tr: { en: { status: "published", data: { title: "Clients" } } } })).toMatchObject({ ok: false });
  });
});
