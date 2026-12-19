import { chromium, expect, test } from "@playwright/test";

test("an artist can find exhibition tools and the guest Open Table from About", async ({ baseURL }) => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(baseURL + "/about");
    const showPrep = page.locator('a[href="/dashboard/exhibitions"]');
    const openTable = page.locator('a[href="/open-table"]');
    await expect(showPrep).toBeVisible();
    await expect(openTable).toBeVisible();
    await expect(page.locator("main")).toContainText(/6개월|six months/);
    await openTable.click();
    await expect(page).toHaveURL(/\/open-table(?:[?#]|$)/);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("This page could not be found");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
    expect(overflow).toBe(false);
  } finally {
    await browser.close();
  }
});
