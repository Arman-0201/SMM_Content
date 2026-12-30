import { expect, test as setup } from "@playwright/test";
import { ACCOUNTS, PASSWORD } from "./accounts";

for (const [role, email] of Object.entries(ACCOUNTS)) {
  setup(`log in ${role}`, async ({ page, context }) => {
    await context.addCookies([{ name: "admin_lang", value: "en", domain: "localhost", path: "/admin" }]);
    const student = role.startsWith("student");
    await page.goto(student ? "/en/login" : "/admin/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(student ? /\/en\/portal$/ : /\/admin$/);
    await context.storageState({ path: `test-results/${role}.json` });
  });
}
