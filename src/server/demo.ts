import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { SAMPLE_JOBS } from "@/sample/generate";
import { samplePayload } from "@/sample/payload";
import type { User } from "./auth";
import { createCompany, type Company } from "./companies";
import { importDataset } from "./datasets";
import { purgeExpired } from "./retention";

const DEMO_HOURS = 24;
/** Keeps a public host from filling its disk. */
const MAX_LIVE_DEMOS = 500;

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
    return { user, company };
  });
}
