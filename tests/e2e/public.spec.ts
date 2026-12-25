import { expect, test } from "./fixtures";

test("the scope check answers with the date in the Directive", async ({ page }) => {
  await page.goto("/check");
  const main = page.getByRole("main");
  for (const [workers, answer] of [["249", "7 June 2027, then every 3 years"], ["250", "7 June 2027, then every year"], ["149", "7 June 2031"]] as const) {
    await page.getByLabel("Number of workers").fill(workers);
    await expect(main.locator("[aria-live]").first()).toContainText(answer);
  }
});

test("the landing page strip works with the keyboard", async ({ page }) => {
  await page.goto("/");
  const live = page.locator("section [aria-live=polite]").first();
  await expect(live).toContainText("7.80% less");
  await page.getByRole("button", { name: "Find the floor" }).focus();
  await page.keyboard.press("Enter");
  await expect(live).toContainText("Not flagged");
  await page.getByRole("slider").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(live).not.toContainText("Not flagged");
});

for (const width of [360, 1280])
  test(`public pages fit a ${width} pixel screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/check", "/method", "/security", "/signin", "/signup"]) {
      expect((await page.goto(path))?.status()).toBe(200);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
