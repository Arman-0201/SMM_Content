import { expect, type Page } from "@playwright/test";

export const SIZES = { mobile: { width: 375, height: 780 }, tablet: { width: 820, height: 1100 }, desktop: { width: 1440, height: 900 } };
/** Collects anything that would appear red in the browser console. */
export function watch(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${m.text()} ${m.location().url}`); });
  return errors;
}
export async function noOverflow(page: Page, where: string) {
  const wide = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return document.documentElement.scrollWidth <= w ? [] : [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 5).map((e) => `${e.tagName}.${e.className}`);
  });
  expect(wide, `${where} is wider than the screen`).toEqual([]);
}
/** Each test gets its own address, so rate limits do not leak between tests. */
let n = 0;
export const address = (seed: number) => ({ "x-real-ip": `10.${seed % 250}.${process.pid % 250}.${++n}` });
export const contact = async (page: Page, email: string) => {
  await page.getByLabel("Full name").fill("Test Visitor");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel(/I agree/).check();
};
