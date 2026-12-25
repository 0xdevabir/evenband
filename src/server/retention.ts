import "server-only";
import { and, eq, lte } from "drizzle-orm";
import { flushDeletes, getDb, schema } from "@/db/client";

const HOUR = 3_600_000;
let lastRun = 0;

/** Deletes sample workspaces and sessions whose time is up. */
export function purgeExpired(now = new Date()): { demos: number } {
  const db = getDb();
  const at = now.toISOString();
  db.delete(schema.sessions).where(lte(schema.sessions.expiresAt, at)).run();
  const demos = db.delete(schema.users).where(and(eq(schema.users.isDemo, true), lte(schema.users.expiresAt, at))).run().changes;
  if (demos) flushDeletes();
  return { demos };
}

/** No scheduler needed: runs at startup, then at most once an hour as people use the app. */
export function purgeIfDue(now = Date.now()) {
  if (now - lastRun < HOUR) return;
  lastRun = now;
  purgeExpired(new Date(now));
}
