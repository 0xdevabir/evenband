import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { importSchema, validateImport, type ImportPayload } from "@/import/validate";
import { createUser } from "@/server/auth";
import { readLimited } from "@/server/body";
import { createCompany } from "@/server/companies";
import { importDataset } from "@/server/datasets";

const payload = (rows: number): ImportPayload =>
  importSchema.parse({
    label: "2026", periodStart: "2026-01-01", periodEnd: "2026-12-31", currency: "EUR",
    numberFormat: "dot", dateFormat: "iso", genderMap: { F: "F", M: "M" },
    rows: Array.from({ length: rows }, (_, i) => ({
      line: i + 2, code: `W-${i}`, sex: i % 2 ? "F" : "M", jobTitle: `Job ${i % 40}`, base: String(20_000 + i), weeklyHours: "38.5", variable: ["100", ""],
    })),
  });

test("5,000 rows are checked and saved in under 5 seconds", async () => {
  const user = (await createUser("import@example.eu", "correct horse battery"))!;
  const company = createCompany(user.id, { name: "Big", country: "SK", headcount: 5000 });
  const body = payload(5000);
  const start = performance.now();
  validateImport(body); // once in the browser
  const result = importDataset(company, user.id, body); // once on the server
  expect(performance.now() - start).toBeLessThan(5000);
  expect(result.ok).toBe(true);
  expect(getDb().select().from(schema.workers).all()).toHaveLength(5000);
  expect(getDb().select().from(schema.jobs).all()).toHaveLength(40);
  expect(getDb().select().from(schema.workers).get()).toMatchObject({ baseCents: 2_000_000, varCents: 10_000, weeklyHoursH: 3850 });
});

test("the server refuses bad rows and saves nothing", async () => {
  const user = (await createUser("bad@example.eu", "correct horse battery"))!;
  const company = createCompany(user.id, { name: "Bad", country: "SK", headcount: 10 });
  const body = payload(3);
  body.rows[2]!.code = body.rows[0]!.code;
  const result = importDataset(company, user.id, body);
  expect(result).toMatchObject({ ok: false, check: { errors: [{ line: 4 }] } });
  expect(getDb().select().from(schema.datasets).where(eq(schema.datasets.companyId, company.id)).all()).toEqual([]);
});

test("a body over the limit is refused, even without a content length", async () => {
  const stream = () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array(600)); c.enqueue(new Uint8Array(600)); c.close(); } });
  const request = () => new Request("http://x/", { method: "POST", body: stream(), duplex: "half" } as RequestInit);
  expect(await readLimited(request(), 1000)).toBeNull();
  expect((await readLimited(request(), 1200))?.length).toBe(1200);
});
