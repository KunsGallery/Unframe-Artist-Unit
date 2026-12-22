import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// A 113.7 × 91 cm work, shown with an example photo of the same shape.
const photo = readFileSync("public/assets/portfolio-example/study-2.jpg");

test.beforeEach(async ({ page }) => {
  await page.route("https://example.invalid/**", (route) => route.fulfill({ contentType: "image/jpeg", headers: { "access-control-allow-origin": "*" }, body: photo }));
});

test("a sized work can be tried in rooms at true scale", async ({ page }) => {
  await page.goto("/works/e2e-artist~w1");
  const pinned = page.locator(".pinned-room .room-scene");
  await expect(pinned).toBeVisible();
  await page.getByRole("button", { name: /See it in a room|공간에 걸어 보기/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('input[value="living"]')).toBeChecked();
  await expect(dialog.locator('input[value="study"]')).toBeDisabled();
  for (const [id, width] of [["living", 450], ["gallery", 750]] as const) {
    await dialog.locator(`input[value="${id}"]`).check({ force: true });
    const wall = (await dialog.locator(".room-scene").boundingBox())!, work = (await dialog.locator(".room-scene-work").boundingBox())!;
    expect(work.width / wall.width).toBeCloseTo(113.7 / width, 2);
    expect(work.width / work.height).toBeCloseTo(113.7 / 91, 1);
  }
  const before = (await dialog.locator(".room-scene-work").boundingBox())!.y;
  await dialog.locator('input[type="range"]').press("End");
  expect((await dialog.locator(".room-scene-work").boundingBox())!.y).toBeLessThan(before);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: /Save image|이미지 저장/ }).click();
  expect((await download).suggestedFilename()).toBe("Blue Room-gallery.jpg");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a work without a size has no room preview", async ({ page }) => {
  await page.goto("/works/e2e-artist~w2");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /See it in a room|공간에 걸어 보기/ })).toHaveCount(0);
});
