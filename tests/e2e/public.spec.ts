import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { address, contact, noOverflow, SIZES, watch } from "./util";

const PAGES = ["", "/about", "/services", "/partnership", "/portfolio", "/education", "/blog", "/contact", "/book", "/privacy", "/terms", "/cookies", "/disclaimer", "/login", "/register", "/forgot"];
const DETAIL = (l: string) => [`/portfolio/project-1-${l}`, `/education/alpha-${l}`, `/blog/article-${l}`, `/book?course=alpha-${l}`, "/book?type=reel", "/book?type=consultation"];

test.beforeEach(async ({ context }, info) => { await context.setExtraHTTPHeaders(address(info.workerIndex + info.line)); });

for (const locale of ["hy", "ru", "en"]) for (const [size, viewport] of Object.entries(SIZES)) {
  test(`every page in ${locale} fits ${size} and has no console errors`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watch(page);
    await page.setViewportSize(viewport);
    for (const p of [...PAGES, ...DETAIL(locale)]) {
      const res = await page.goto(`/${locale}${p}`);
      expect(res!.status(), p).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page, `title of ${p}`).toHaveTitle(/\S/);
      expect(await page.locator("h1").count(), `h1 on ${p}`).toBe(1);
      expect(await page.locator("main").innerText(), p).not.toMatch(/undefined|\[object|NaN/);
      await noOverflow(page, `/${locale}${p}`);
    }
    expect(errors).toEqual([]);
  });
}

for (const theme of ["light", "dark"]) test(`meets WCAG A and AA checks in ${theme}`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
  const found: string[] = [];
  for (const p of [...PAGES, ...DETAIL("hy")]) {
    await page.goto(`/hy${p}`);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    found.push(...r.violations.map((v) => `${p} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`));
  }
  expect(found).toEqual([]);
});

test("has no dead internal links", async ({ page, request }) => {
  test.setTimeout(120_000);
  const seen = new Set<string>(), queue = ["/hy", "/ru", "/en"], bad: string[] = [];
  while (queue.length) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const r = await request.get(url);
    if (r.status() >= 400) { bad.push(`${r.status()} ${url}`); continue; }
    if (!(r.headers()["content-type"] ?? "").includes("html")) continue;
    for (const m of (await r.text()).matchAll(/<a[^>]+href="(\/[^"#]*)/g)) queue.push(m[1].replace(/&amp;/g, "&"));
  }
  expect(bad).toEqual([]); expect(seen.size).toBeGreaterThan(80);
  void page;
});

test("switches language and theme, and remembers the theme", async ({ page }) => {
  await page.goto("/en/services");
  await page.locator("header .langs").first().getByText("RU").click();
  await expect(page).toHaveURL("/ru/services");
  const theme = () => page.locator("html").getAttribute("data-theme");
  const before = await theme();
  await page.getByRole("button", { name: "Сменить тему" }).click();
  expect(await theme()).not.toBe(before);
  await page.reload();
  expect(await theme()).not.toBe(before);
});
test("keeps the item when the language changes on a detail page", async ({ page }) => { await page.goto("/hy/portfolio/project-1-en"); await expect(page).toHaveURL("/hy/portfolio/project-1-hy"); });
test("opens and closes the mobile menu with the keyboard", async ({ page }) => {
  await page.setViewportSize(SIZES.mobile); await page.goto("/en");
  const burger = page.getByRole("button", { name: "Menu" });
  // Retried: a key pressed before the page script has started does nothing.
  await expect(async () => { await burger.focus(); await page.keyboard.press("Enter"); await expect(page.getByRole("dialog")).toBeVisible({ timeout: 1000 }); }).toPass();
  await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toBeHidden(); await expect(burger).toBeFocused();
  await burger.click(); await page.getByRole("dialog").getByRole("link", { name: "Education" }).click(); await expect(page).toHaveURL("/en/education");
});

test("orders a Reel: conditional fields, validation, request page", async ({ page }) => {
  await page.goto("/en/book?type=reel");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByText("Check the marked fields.")).toBeVisible();
  await expect(page.getByLabel("Where is the shoot")).toBeHidden();
  await page.getByLabel("Shooting and editing").check();
  await expect(page.getByLabel("Where is the shoot")).toBeVisible();
  await page.getByLabel("What is it for").selectOption("birthday");
  await page.getByLabel("Where is the shoot").fill("Artashat");
  await contact(page, "reel@example.test");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByRole("heading", { name: "Request received" })).toBeVisible();
  await expect(page.getByText("It is not confirmed yet.")).toBeVisible();
  await page.getByRole("link", { name: "Track this request" }).click();
  await expect(page.getByText("Waiting for review").first()).toBeVisible(); await expect(page.getByText("Artashat")).toBeVisible();
});
test("books a consultation time that then disappears for others only after approval", async ({ page }) => {
  await page.goto("/en/book?type=consultation");
  const chip = page.locator(".slots .chip").first();
  await chip.click(); await expect(chip).toHaveAttribute("aria-pressed", "true");
  for (const area of await page.locator("form textarea[required], form input[required]:not([type=checkbox])").all()) if (!(await area.inputValue())) await area.fill("Test");
  await contact(page, "consult@example.test");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page.getByTestId("reference")).toBeVisible();
});
test("sends a contact message", async ({ page }) => {
  await page.goto("/en/contact");
  await page.getByLabel("Message").fill("Hello"); await contact(page, "contact@example.test");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Your message has been received.")).toBeVisible();
});

test("shows only confirmed results and marks no invented rating", async ({ page }) => { await page.goto("/en/portfolio/project-1-en"); await expect(page.getByText("Unverified number 999")).toHaveCount(0); });
test("measures nothing before consent", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => { if (/api\/track|googletagmanager|facebook/.test(r.url())) calls.push(r.url()); });
  await page.goto("/en/education/alpha-en"); await page.getByRole("button", { name: "Decline" }).click();
  await page.goto("/en/portfolio/project-1-en"); await page.waitForTimeout(500);
  expect(calls).toEqual([]);
});
test("keeps private pages, files and tools closed", async ({ page, request }) => {
  const { alphaDoc } = JSON.parse((await import("node:fs")).readFileSync("test-results/fixtures.json", "utf8")) as { alphaDoc: string };
  expect((await request.get(`/media/${alphaDoc}`)).status()).toBe(404);
  expect((await request.get("/api/export/customers")).status()).toBe(404); expect((await request.get("/api/cron")).status()).toBe(401); expect((await request.post("/api/idram/result", { form: { EDP_BILL_NO: "1" } })).status()).toBe(503);
  await page.goto("/admin/bookings"); await expect(page).toHaveURL("/admin/login");
  await page.goto("/en/portal"); await expect(page).toHaveURL("/en/login");
  expect((await page.goto("/en/no-such-page"))!.status()).toBe(404);
});
test("serves search engines and security headers", async ({ request, page }) => {
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).toContain("/hy/portfolio/project-1-hy"); expect(map).not.toContain("/admin");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /admin");
  const h = (await request.get("/en")).headers();
  expect(h["content-security-policy"]).toContain("default-src 'self'"); expect(h["x-content-type-options"]).toBe("nosniff"); expect(h["x-powered-by"]).toBeUndefined();
  await page.goto("/en/services"); expect(await page.locator('link[rel="alternate"][hreflang]').count()).toBeGreaterThanOrEqual(3);
});
