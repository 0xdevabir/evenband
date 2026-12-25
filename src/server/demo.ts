import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { addDays, localToday } from "@/engine/dates";
import { SAMPLE_JOBS } from "@/sample/generate";
import { samplePayload } from "@/sample/payload";
import type { User } from "./auth";
import { createCompany, type Company } from "./companies";
import { importDataset } from "./datasets";
import { logRequest } from "./requests";
import { purgeExpired } from "./retention";

const DEMO_HOURS = 24;
/** Keeps a public host from filling its disk. */
const MAX_LIVE_DEMOS = 500;
/** One request that is due soon, and one that shows why small groups need a rule. */
const SAMPLE_REQUESTS = [
  { job: "Machine operator", daysAgo: 50, channel: "worker" },
  { job: "Accountant", daysAgo: 12, channel: "representative" },
] as const;

export function createDemo(now = new Date()): { user: User; company: Company } | null {
  purgeExpired(now);
  const db = getDb();
  const live = db.select({ n: count() }).from(schema.users).where(eq(schema.users.isDemo, true)).get()!.n;
  if (live >= MAX_LIVE_DEMOS) return null;

  return db.transaction(() => {
    const user = db
      .insert(schema.users)
      .values({
        email: `demo-${randomUUID()}@invalid`,
        // Not a hash, so no password can ever match it.
        passwordHash: "none",
        isDemo: true,
        expiresAt: new Date(now.getTime() + DEMO_HOURS * 3_600_000).toISOString(),
      })
      .returning()
      .get();
    const company = createCompany(user.id, { name: "Example Foods", country: "SK", headcount: 180 });
    const outcome = importDataset(company, user.id, samplePayload(), true);
    if (!outcome.ok) throw new Error("The sample file did not pass its own checks.");
    for (const [title, scores] of Object.entries(SAMPLE_JOBS)) {
      db.update(schema.jobs).set(scores).where(and(eq(schema.jobs.datasetId, outcome.datasetId), eq(schema.jobs.title, title))).run();
    }
    for (const { job, daysAgo, channel } of SAMPLE_REQUESTS) {
      const { code } = db
        .select({ code: schema.workers.code })
        .from(schema.workers)
        .innerJoin(schema.jobs, eq(schema.jobs.id, schema.workers.jobId))
        .where(and(eq(schema.jobs.datasetId, outcome.datasetId), eq(schema.jobs.title, job)))
        .orderBy(asc(schema.workers.code))
        .limit(1)
        .get()!;
      logRequest(company, user.id, { datasetId: outcome.datasetId, code, receivedOn: addDays(localToday(now), -daysAgo), channel });
    }
    return { user, company };
  });
}
