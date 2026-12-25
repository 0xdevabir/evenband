import { expect, test } from "./fixtures";

// PRD 2.7, Fixture A, as a payroll export would write it: semicolons, decimal commas, K for a woman.
const rows = [
  "M1;Jan Test;M;C3;Operator;2000;40.000,00;4.000,00",
  "M2;Piet Test;M;C3;Operator;2000;44.000,00;0",
  "M3;Tom Test;M;C3;Operator;1000;21.000,00;1.000,00",
  "W1;Eva Test;K;C3;Operator;2000;38.000,00;2.000,00",
  "W2;Ada Test;K;C3;Operator;1000;20.000,00;0",
  "W3;Iris Test;K;C3;Operator;2000;42.000,00;1.000,00",
  "M4;Rob Test;M;C5;Engineer;2000;60.000,00;6.000,00",
  "M5;Kees Test;M;C5;Engineer;2000;64.000,00;0",
  "W4;Lena Test;K;C5;Engineer;2000;62.000,00;3.000,00",
  "W5;Mia Test;K;C5;Engineer;1000;30.000,00;500,00",
];
const csv = ["Employee ID;Name;Gender;Category;Job title;Hours;Basic pay;Bonus", ...rows].join("\n");

test("an account, a company and an imported file give the figures worked out by hand", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Email").fill("e2e@example.eu");
  await page.getByLabel("Password").fill("a long test password");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL(/\/companies$/);
  await page.getByLabel("Company name").fill("Test Works");
  await page.getByLabel("Country").selectOption("NL");
  await page.getByLabel("Number of workers").fill("160");
  await page.getByRole("button", { name: /^(Add|Create)/ }).click();
  await page.waitForURL(/\/c\/[^/]+/);
  const company = new URL(page.url()).pathname.split("/").slice(0, 3).join("/");

  await page.goto(`${company}/import`);
  await page.setInputFiles("#payroll-file", { name: "payroll.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  const genders = page.locator("fieldset").first().locator("label");
  await genders.filter({ hasText: /^K/ }).locator("select").selectOption("F");
  await genders.filter({ hasText: /^M/ }).locator("select").selectOption("M");
  await expect(page.getByRole("button", { name: /^Check/ })).toBeDisabled();
  await page.locator("textarea").fill("Scored on the four criteria by HR and the works council.");
  await page.getByRole("button", { name: /^Check/ }).click();

  // Names stay in the browser: they are in the file, not in what is sent.
  const [sent] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/api/")),
    page.getByRole("button", { name: /^Import 10/ }).click(),
  ]);
  expect(sent.postData()).not.toContain("Eva Test");
  // The file brings its own categories, so there is nothing to group: straight to the figures.
  await page.waitForURL(/\/measures$/);

  const main = page.getByRole("main");
  for (const figure of ["4.96%", "2.27%", "41.67%", "50.00%", "6.82%", "3.08%"]) await expect(main).toContainText(figure);
  await expect(main).not.toContainText("6.95%");
});

test("a form posted from another site is refused", async ({ request }) => {
  const r = await request.post("/api/demo", { headers: { origin: "https://elsewhere.example" }, maxRedirects: 0 });
  expect(r.status()).toBe(403);
});
