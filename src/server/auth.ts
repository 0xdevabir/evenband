import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, lt } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { hashPassword, verifyPassword } from "./password";

const { users, sessions, loginAttempts } = schema;

export const SESSION_DAYS = 14;
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60_000;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const normaliseEmail = (email: string) => email.trim().toLowerCase();

export type User = typeof users.$inferSelect;

export async function createUser(email: string, password: string): Promise<User | null> {
  const passwordHash = await hashPassword(password);
  const [user] = getDb()
    .insert(users)
    .values({ email: normaliseEmail(email), passwordHash })
    .onConflictDoNothing()
    .returning()
    .all();
  return user ?? null;
}

/** Five failures within 15 minutes block an email for 15 minutes after the last one. */
function isBlocked(emailHash: string, now: number): boolean {
  const recent = getDb()
    .select()
    .from(loginAttempts)
    .where(eq(loginAttempts.emailHash, emailHash))
    .orderBy(desc(loginAttempts.at))
    .limit(MAX_FAILURES)
    .all();
  if (recent.length < MAX_FAILURES) return false;
  const newest = Date.parse(recent[0]!.at);
  const oldest = Date.parse(recent[MAX_FAILURES - 1]!.at);
  return now - newest < WINDOW_MS && newest - oldest <= WINDOW_MS;
}

let decoy: Promise<string> | undefined;

export type SignInResult = { ok: true; user: User } | { ok: false; reason: "wrong" | "blocked" };

export async function signIn(email: string, password: string, now = Date.now()): Promise<SignInResult> {
  const db = getDb();
  const address = normaliseEmail(email);
  const emailHash = sha256(address);
  db.delete(loginAttempts).where(lt(loginAttempts.at, new Date(now - 2 * WINDOW_MS).toISOString())).run();
  if (isBlocked(emailHash, now)) return { ok: false, reason: "blocked" };

  const user = db.select().from(users).where(and(eq(users.email, address), eq(users.isDemo, false))).get();
  // Do the same work for an unknown email, so the answer takes the same time.
  const valid = await verifyPassword(password, user?.passwordHash ?? (await (decoy ??= hashPassword("decoy"))));
  if (!user || !valid) {
    db.insert(loginAttempts).values({ emailHash, at: new Date(now).toISOString() }).run();
    return { ok: false, reason: "wrong" };
  }
  db.delete(loginAttempts).where(eq(loginAttempts.emailHash, emailHash)).run();
  return { ok: true, user };
}

/** Returns the cookie token. Only its hash is stored. */
export function createSession(userId: string, expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)) {
  const token = randomBytes(32).toString("base64url");
  getDb().insert(sessions).values({ id: sha256(token), userId, expiresAt: expiresAt.toISOString() }).run();
  return { token, expiresAt };
}

export function userForToken(token: string, now = new Date()): User | null {
  const row = getDb()
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sha256(token)), gt(sessions.expiresAt, now.toISOString())))
    .get();
  if (!row) return null;
  if (row.user.expiresAt && row.user.expiresAt <= now.toISOString()) return null;
  return row.user;
}

export function endSession(token: string) {
  getDb().delete(sessions).where(eq(sessions.id, sha256(token))).run();
}
