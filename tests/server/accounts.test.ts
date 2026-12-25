import { expect, test } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { createSession, createUser, endSession, signIn, userForToken } from "@/server/auth";
import { createCompany, listCompanies, ownedCompany, ownedDataset } from "@/server/companies";
import { sameOrigin } from "@/server/session";

const PASSWORD = "correct horse battery";
const input = { name: "Acme", country: "SK", headcount: 180 };

test("sign up stores a salted hash and refuses a second account for the same email", async () => {
  const a = await createUser(" Ana@Example.eu ", PASSWORD);
  const b = await createUser("bea@example.eu", PASSWORD);
  expect(a!.email).toBe("ana@example.eu");
  expect(a!.passwordHash).not.toContain(PASSWORD);
  expect(a!.passwordHash).not.toBe(b!.passwordHash);
  expect(await createUser("ANA@example.eu", PASSWORD)).toBeNull();
});

test("an unknown email and a wrong password look the same", async () => {
  expect(await signIn("nobody@example.eu", PASSWORD)).toEqual({ ok: false, reason: "wrong" });
  expect(await signIn("ana@example.eu", "wrong password")).toEqual({ ok: false, reason: "wrong" });
  expect(await signIn("ana@example.eu", PASSWORD)).toMatchObject({ ok: true });
});

test("five failures in 15 minutes block the email for 15 minutes, even with the right password", async () => {
  const t0 = Date.now();
  const minute = 60_000;
  for (let i = 0; i < 5; i++) expect(await signIn("bea@example.eu", "nope", t0 + i * minute)).toMatchObject({ reason: "wrong" });
  expect(await signIn("bea@example.eu", PASSWORD, t0 + 5 * minute)).toEqual({ ok: false, reason: "blocked" });
  expect(await signIn("bea@example.eu", PASSWORD, t0 + 18 * minute)).toEqual({ ok: false, reason: "blocked" });
  expect(await signIn("ana@example.eu", PASSWORD, t0 + 5 * minute)).toMatchObject({ ok: true });
  expect(await signIn("bea@example.eu", PASSWORD, t0 + 20 * minute)).toMatchObject({ ok: true });
});

test("sessions: the token is not stored, and it stops working on sign out or expiry", async () => {
  const user = (await createUser("cy@example.eu", PASSWORD))!;
  const { token } = createSession(user.id);
  expect(getDb().select().from(schema.sessions).all().map((s) => s.id)).not.toContain(token);
  expect(userForToken(token)?.id).toBe(user.id);
  expect(userForToken(token, new Date(Date.now() + 15 * 86_400_000))).toBeNull();
  endSession(token);
  expect(userForToken(token)).toBeNull();
});

test("a user cannot reach another user's company or dataset", async () => {
  const [a, b] = await Promise.all([createUser("d@example.eu", PASSWORD), createUser("e@example.eu", PASSWORD)]);
  const mine = createCompany(a!.id, input);
  const theirs = createCompany(b!.id, input);
  const dataset = getDb()
    .insert(schema.datasets)
    .values({
      companyId: mine.id, label: "2026", currency: "EUR", periodStart: "2026-01-01", periodEnd: "2026-12-31",
      categorySource: "scored", rowsTotal: 0, deleteRowsAfter: "2027-12-25",
    })
    .returning()
    .get();
  expect(ownedCompany(a!.id, mine.id)?.name).toBe("Acme");
  expect(ownedCompany(b!.id, mine.id)).toBeNull();
  expect(ownedDataset(mine, dataset.id)?.id).toBe(dataset.id);
  expect(ownedDataset(theirs, dataset.id)).toBeNull();
  expect(listCompanies(b!.id).map((c) => c.id)).toEqual([theirs.id]);
});

test("the reporting schedule starts from the headcount", async () => {
  const user = getDb().select().from(schema.users).where(eq(schema.users.email, "ana@example.eu")).get()!;
  expect(createCompany(user.id, input).settings).toMatchObject({ firstReportDate: "2027-06-07", frequencyYears: 3 });
  expect(createCompany(user.id, { ...input, headcount: 99 }).settings).toMatchObject({ firstReportDate: null, frequencyYears: null });
});

test("route handlers accept only requests from the same origin", () => {
  const request = (origin?: string) =>
    new Request("http://pay.example.eu/api", { method: "POST", headers: { host: "pay.example.eu", ...(origin && { origin }) } });
  expect(sameOrigin(request("http://pay.example.eu"))).toBe(true);
  expect(sameOrigin(request("http://evil.example"))).toBe(false);
  expect(sameOrigin(request("null"))).toBe(false);
  expect(sameOrigin(request())).toBe(false);
});
