import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";

export function GET() {
  try {
    getDb().get(sql`select 1`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
