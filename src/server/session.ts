import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createSession, endSession, userForToken, type User } from "./auth";
import { appOrigin } from "./env";
import { purgeIfDue } from "./retention";

const COOKIE = "evenband_session";

async function isHttps() {
  const origin = appOrigin();
  if (origin) return origin.startsWith("https://");
  return (await headers()).get("x-forwarded-proto") === "https";
}

export async function startSession(user: User) {
  const { token, expiresAt } = createSession(user.id, user.expiresAt ? new Date(user.expiresAt) : undefined);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isHttps(),
    path: "/",
    expires: expiresAt,
  });
}

export async function stopSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) endSession(token);
  jar.delete(COOKIE);
}

export const currentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  purgeIfDue();
  return userForToken(token);
});

export async function requireUser(): Promise<User> {
  return (await currentUser()) ?? redirect("/signin");
}

/** Route handlers that change data call this. Server actions get the same check from Next.js. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const allowed = appOrigin();
  if (allowed) return origin === allowed;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}
