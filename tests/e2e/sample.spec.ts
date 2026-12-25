import { expect, test } from "./fixtures";

test("from the sample company to a printed report", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open the sample company" }).click();
  await page.waitForURL(/\/c\/[^/]+$/);
  const company = new URL(page.url()).pathname;
  const steps = page.getByRole("navigation", { name: "Report steps" });

  // Record a reason for one flagged category. It cannot be marked ready while it is empty.
  await steps.getByRole("link", { name: /Flags/ }).click();
  await page.getByRole("link", { name: "Band 5" }).click();
  await page.getByRole("button", { name: "Mark reason ready" }).click();
  await expect(page.getByText("Choose at least one factor.")).toBeVisible();
  await page.getByLabel("Location").check();
  await page.getByLabel("Reason", { exact: true }).fill("The River site pays a supplement to every job in this band.");
  await page.getByLabel("Workers' representatives").selectOption("not_consulted");
  await page.getByRole("button", { name: "Mark reason ready" }).click();
  await expect(page.getByText("Reason recorded.").first()).toBeVisible();

  // Price a fix for another one and keep it.
  await steps.getByRole("link", { name: /Flags/ }).click();
  await page.getByRole("link", { name: "Band 3" }).click();
  const simulator = page.locator("#simulator");
  await simulator.getByRole("button", { name: "Find the lowest floor that works" }).click();
  await expect(simulator.locator("dl")).toContainText("4.99%");
  await simulator.getByLabel("Name this scenario").fill("Lowest floor");
  await simulator.getByRole("button", { name: "Save scenario" }).click();
  await expect(simulator.getByText('Saved "Lowest floor"')).toBeVisible();

  // Save the report and check what goes on paper.
  await steps.getByRole("link", { name: /Report/ }).click();
  await page.getByRole("button", { name: "Save report" }).click();
  await page.waitForURL(/\/reports\/[^/]+$/);
  const report = new URL(page.url()).pathname;
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("banner")).toBeHidden();
  const sheet = page.getByRole("main");
  await expect(sheet).toContainText("not legal advice");
  await expect(sheet).toContainText("The River site pays a supplement to every job in this band.");
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await page.emulateMedia({ media: null });

  const csv = await page.request.get(`/api${report}/measures.csv`);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("not legal advice");

  // Another visitor with the link gets nothing.
  const stranger = await browser.newContext();
  const visit = await stranger.newPage();
  await visit.goto(`http://localhost:3101${report}`);
  await expect(visit).toHaveURL(/\/signin/);
  expect((await stranger.request.get(`http://localhost:3101/api${report}/measures.csv`)).status()).toBe(401);
  await visit.goto("http://localhost:3101/");
  await visit.getByRole("button", { name: "Open the sample company" }).click();
  await visit.waitForURL(/\/c\/[^/]+$/);
  expect((await visit.goto(`http://localhost:3101${company}`))?.status()).toBe(404);
  expect((await stranger.request.get(`http://localhost:3101/api${report}/measures.csv`)).status()).toBe(404);
  await stranger.close();
});
