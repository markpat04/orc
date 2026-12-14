import { test as base, expect } from "@playwright/test";

// Exercise normal page teardown before disposing a browser context containing GPU workers.
export const test = base.extend({
  page: async ({ page }, use) => {
    await use(page);
    if (!page.isClosed()) await page.goto("about:blank", { timeout: 10000 });
  },
});
export { expect };
