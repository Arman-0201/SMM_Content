import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type BrowserContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { ACCOUNTS } from "./accounts";
import { address, contact, noOverflow, SIZES, watch } from "./util";

const opened: BrowserContext[] = [];
test.afterEach(async () => { await Promise.all(opened.splice(0).map((c) => c.close())); });
const as = async (browser: Browser, who: keyof typeof ACCOUNTS | null, seed: number) => { const c = await browser.newContext({ baseURL: "http://localhost:3100", locale: "en-US", storageState: who ? `test-results/${who}.json` : undefined, extraHTTPHeaders: address(seed) }); opened.push(c); return c; };
const PATHS = ["", "/bookings", "/calendar", "/calendar?view=week", "/calendar?view=day", "/leads", "/leads?kind=brief", "/customers", "/enrollments", "/certificates", "/students", "/users", "/users/new", "/roles", "/media", "/pages", "/pages/new", "/translations", "/seo", "/analytics", "/notifications", "/settings", "/branding", "/integrations", "/audit"];
const RES = ["services", "partnership", "reelServices", "serviceCategories", "packages", "projects", "projectCategories", "experiences", "achievements", "statistics", "testimonials", "faqs", "faqCategories", "articles", "articleCategories", "tags", "navItems", "courses", "workshops", "mentorships", "individualLessons", "cohorts", "classSessions", "courseModules", "lessons", "materials", "announcements", "certificateTemplates", "forms", "availabilityRules", "availabilityExceptions", "redirects", "mediaFolders"];

for (const [size, viewport] of Object.entries(SIZES)) for (const part of size === "desktop" ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]) test(`every admin screen opens on ${size}, part ${part + 1}`, async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await (await as(browser, "super_admin", 1)).newPage();
  const errors = watch(page), a11y: string[] = [];
  await page.setViewportSize(viewport);
  const all = [...PATHS, ...RES.map((r) => `/c/${r}`), "/c/emailTemplates", ...(size === "tablet" ? [] : RES.map((r) => `/c/${r}/new`))].filter((_, i) => i % (size === "desktop" ? 6 : 3) === part);
  for (const p of all) {
    const res = await page.goto(`/admin${p}`);
    expect(res!.status(), p).toBe(200);
    expect(page.url(), p).not.toContain("denied");
    expect(await page.locator("main h1").count(), `h1 on ${p}`).toBe(1);
    await noOverflow(page, `/admin${p}`);
    if (size === "desktop") a11y.push(...(await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.map((v) => `${p} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`));
  }
  expect(errors).toEqual([]); expect(a11y).toEqual([]);
});

test("creates a project with an uploaded picture and publishes it", async ({ browser }) => {
  const page = await (await as(browser, "content_manager", 2)).newPage();
  await page.goto("/admin/c/projects/new");
  await page.getByRole("tab", { name: /English/ }).click();
  await page.getByLabel("Title *").fill("Made in admin");
  await page.getByRole("group", { name: "Cover image" }).getByRole("button", { name: "Choose a file" }).click();
  await page.locator("dialog[open] input[type=file]").setInputFiles(".data/e2e-uploads/e2e/cover-1.png");
  await expect(page.getByRole("group", { name: "Cover image" }).locator(".picked img")).toBeVisible();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page).toHaveURL(/projects\/[0-9a-f-]{36}$/);
  await page.goto("/en/portfolio/made-in-admin"); await expect(page.getByRole("heading", { level: 1, name: "Made in admin" })).toBeVisible();
  expect((await page.goto("/ru/portfolio/made-in-admin"))!.url()).toMatch(/\/ru\/portfolio$/); // not translated: list, not a mixed page
});

test("edits a page: draft stays private, preview shows it, publish releases it", async ({ browser }) => {
  const ctx = await as(browser, "content_manager", 3), page = await ctx.newPage();
  await page.goto("/admin/pages"); await page.getByRole("link", { name: "Պատասխանատվության սահմանափակում" }).click();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByLabel("Type", { exact: true }).selectOption("cta"); await page.getByRole("button", { name: "Add section" }).click();
  await page.locator('[data-section="cta"]').getByLabel("Heading", { exact: true }).fill("Fresh section");
  await page.getByRole("button", { name: "Save draft" }).click(); await expect(page.getByText("Draft differs from the live page")).toBeVisible();
  const site = await ctx.newPage();
  await site.goto("/en/disclaimer"); await expect(site.getByText("Fresh section")).toHaveCount(0);
  const id = page.url().split("/").pop();
  await site.goto(`/en/preview/${id}`); await expect(site.getByText("Fresh section")).toBeVisible();
  const guest = await (await as(browser, null, 4)).newPage(); expect((await guest.goto(`/en/preview/${id}`))!.status()).toBe(404);
  await page.getByRole("button", { name: "Publish", exact: true }).click(); await expect(page.getByRole("status").getByText("Published")).toBeVisible();
  await expect(async () => { await site.goto("/en/disclaimer"); await expect(site.getByText("Fresh section")).toBeVisible({ timeout: 1000 }); }).toPass();
});

test("writes a formatted article", async ({ browser }) => {
  const page = await (await as(browser, "content_manager", 5)).newPage();
  await page.goto("/admin/c/articles/new"); await page.getByRole("tab", { name: /English/ }).click();
  await page.getByLabel("Title *").fill("Editor article");
  const box = page.getByRole("textbox", { name: "Content" });
  await box.click(); await page.getByRole("button", { name: "H2" }).click(); await page.keyboard.type("Big idea"); await page.keyboard.press("Enter"); await page.keyboard.type("Plain words");
  await page.getByRole("button", { name: "Publish", exact: true }).click(); await expect(page).toHaveURL(/articles\/[0-9a-f-]{36}$/);
  await page.goto("/en/blog/editor-article"); await expect(page.getByRole("heading", { level: 2, name: "Big idea" })).toBeVisible();
});

test("full enrolment: request, approval, payment, account, lesson, certificate", async ({ browser }) => {
  test.setTimeout(120_000);
  const visitor = await (await as(browser, null, 6)).newPage();
  await visitor.goto("/en/book?course=gamma-en");
  for (const x of await visitor.locator("form textarea[required], form input[required]:not([type=checkbox]):not([type=radio])").all()) if (!(await x.inputValue())) await x.fill("Test");
  for (const g of await visitor.locator('form [role="radiogroup"][aria-required="true"]').all()) await g.getByRole("radio").first().check();
  for (const x of await visitor.locator("form select[required]").all()) await x.selectOption({ index: 1 });
  await contact(visitor, "newstudent@example.test");
  await visitor.getByRole("button", { name: "Send request" }).click();
  const ref = await visitor.getByTestId("reference").innerText();
  await visitor.getByRole("link", { name: "Track this request" }).click(); await visitor.waitForURL(/request/);

  const staff = await (await as(browser, "super_admin", 7)).newPage();
  await staff.goto(`/admin/bookings?q=${ref}`); await staff.locator("table a.title").first().click();
  await staff.getByLabel("Message to the customer").fill("Welcome aboard"); await staff.locator('[data-status="approved"]').click();
  await expect(staff.getByText("Email is not configured, so no message was sent.").first()).toBeVisible();
  await visitor.reload(); await expect(visitor.getByText("Welcome aboard")).toBeVisible();
  await staff.locator('[data-status="awaiting_payment"]').click();
  await expect(staff.locator(".top .tag")).toHaveText("Awaiting payment");
  await staff.getByLabel("Amount").fill("80000"); await staff.getByLabel("Transaction reference").fill("BANK-1"); await staff.getByRole("button", { name: "Add", exact: true }).click();
  await expect(staff.locator(".top .tag")).toHaveText("Paid");
  const invite = await staff.getByLabel("Send this link to the student. It is shown once:").inputValue();

  await visitor.goto(invite); await visitor.getByLabel("New password").fill("my new password"); await visitor.getByRole("button", { name: "Set password" }).click();
  await visitor.getByRole("main").getByRole("link", { name: "Log in" }).click();
  await visitor.getByLabel("Email").fill("newstudent@example.test"); await visitor.getByLabel("Password").fill("my new password"); await visitor.getByRole("button", { name: "Log in" }).click();
  await visitor.getByRole("link", { name: "Open", exact: true }).click();
  await visitor.getByText("Test lesson").click(); await expect(visitor.getByText("Private lesson of Gamma")).toBeVisible();

  await staff.locator('[data-status="completed"]').click(); await expect(staff.locator(".top .tag")).toHaveText("Completed");
  await staff.goto("/admin/enrollments?q=newstudent"); await staff.locator("table a.title").first().click();
  await staff.getByRole("button", { name: "Issue certificate" }).click(); await expect(staff.getByRole("link", { name: /^GA-/ })).toBeVisible();
  await visitor.goto("/en/portal/certificates"); await visitor.getByRole("link", { name: "Open", exact: true }).click(); await expect(visitor.getByText("Test Gamma")).toBeVisible();
  const [file] = await Promise.all([visitor.waitForEvent("download"), visitor.getByRole("link", { name: /Download/ }).click()]);
  expect(readFileSync((await file.path())!).subarray(0, 5).toString()).toBe("%PDF-");
  await file.saveAs("test-results/certificate.pdf");
});

test("keeps one student's lessons and files away from another", async ({ browser }) => {
  const { alphaDoc, betaDoc } = JSON.parse(readFileSync("test-results/fixtures.json", "utf8")) as Record<string, string>;
  const [a, b] = [await as(browser, "student_a", 8), await as(browser, "student_b", 9)];
  expect((await a.request.get(`/media/${alphaDoc}`)).status()).toBe(200); expect((await a.request.get(`/media/${betaDoc}`)).status()).toBe(404); expect((await b.request.get(`/media/${alphaDoc}`)).status()).toBe(404);
  const pa = await a.newPage(); await pa.goto("/en/portal"); await expect(pa.getByText("Test Alpha")).toBeVisible(); await expect(pa.getByText("Test Beta")).toHaveCount(0);
  await pa.getByRole("link", { name: "Open", exact: true }).click(); await pa.waitForURL(/courses\//);
  const pb = await b.newPage(); expect((await pb.goto(pa.url()))!.status()).toBe(404);
  await pb.goto("/admin"); expect(new URL(pb.url()).pathname).not.toContain("/admin");
  for (const p of ["/en/portal", "/en/portal/requests", "/en/portal/profile", "/en/portal/certificates", new URL(pa.url()).pathname]) for (const v of Object.values(SIZES)) { await pa.setViewportSize(v); await pa.goto(p); await noOverflow(pa, p); }
});

test("hides modules a role may not use", async ({ browser }) => {
  const page = await (await as(browser, "booking_manager", 10)).newPage();
  await page.goto("/admin"); await expect(page.getByRole("link", { name: "Users", exact: true })).toHaveCount(0);
  await page.goto("/admin/users"); await expect(page.getByText("You do not have permission to open that page.")).toBeVisible();
  await page.goto("/admin/c/services"); await expect(page).toHaveURL(/denied/);
});

test("settings, reordering and Armenian interface", async ({ browser }) => {
  const ctx = await as(browser, "super_admin", 11), page = await ctx.newPage();
  await page.goto("/admin/settings"); await page.locator("#contact").getByLabel("Phone").or(page.locator("#contact input").nth(1)).first().fill("+374 00 000000");
  await page.locator("#contact").getByRole("button", { name: "Save" }).click(); await expect(page.getByText("Saved")).toBeVisible();
  await expect(async () => { await page.goto("/en/contact"); await expect(page.getByRole("link", { name: "+374 00 000000" }).first()).toBeVisible({ timeout: 1000 }); }).toPass();
  await page.goto("/admin/c/faqs"); const first = await page.locator("tbody a.title").first().innerText();
  await page.getByRole("button", { name: "Move down" }).first().click(); await expect(page.locator("tbody a.title").nth(1)).toHaveText(first);
  await page.getByRole("button", { name: "Հայերեն" }).click(); await expect(page.locator("html")).toHaveAttribute("lang", "hy"); await expect(page.getByRole("link", { name: "Ամրագրումներ" }).or(page.getByRole("link", { name: /Հայտեր/ })).first()).toBeVisible();
});
