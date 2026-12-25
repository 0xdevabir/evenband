import { expect, test } from "vitest";
import { getDb, schema } from "@/db/client";
import { analyse, datasetWorkers } from "@/server/analysis";
import { createSession, createUser, signIn, userForToken } from "@/server/auth";
import { createCompany, listDatasets } from "@/server/companies";
import { createDemo } from "@/server/demo";
import { purgeExpired } from "@/server/retention";

test("a demo opens with results and is purged after 24 hours, leaving real accounts alone", async () => {
  const real = (await createUser("real@example.eu", "correct horse battery"))!;
  createCompany(real.id, { name: "Real", country: "SK", headcount: 100 });

  // Any time works, but it has to be ahead of the clock so that nothing else counts as expired.
  const start = Date.now() + 1000;
  const { user, company } = createDemo(new Date(start))!;
  const dataset = listDatasets(company.id)[0]!;
  expect(dataset.isSample).toBe(true);
  const { measures, categories } = analyse(datasetWorkers(company, dataset), company.settings);
  expect(measures.counts).toMatchObject({ women: 97, men: 83, uncategorised: 0 });
  expect(categories.filter((c) => c.flag.flagged)).toHaveLength(3);
  expect(await signIn(user.email, "none")).toEqual({ ok: false, reason: "wrong" });

  const end = start + 24 * 3_600_000;
  const { token } = createSession(user.id, new Date(user.expiresAt!));
  expect(userForToken(token, new Date(end - 1))?.id).toBe(user.id);
  expect(userForToken(token, new Date(end))).toBeNull();

  expect(purgeExpired(new Date(end - 1)).demos).toBe(0);
  expect(purgeExpired(new Date(end)).demos).toBe(1);
  expect(getDb().select().from(schema.workers).all()).toEqual([]);
  expect(getDb().select().from(schema.companies).all().map((c) => c.name)).toEqual(["Real"]);
});
