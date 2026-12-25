import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db/client";

export type AuditKind =
  | "company_created"
  | "import"
  | "export"
  | "delete"
  | "settings"
  | "grouping"
  | "review"
  | "report"
  | "request";

/** `detail` is a short sentence with no pay figures and no worker codes. */
export function audit(companyId: string, userId: string | null, kind: AuditKind, detail: string) {
  getDb().insert(schema.auditEvents).values({ companyId, userId, kind, detail }).run();
}

export const listAudit = (companyId: string, limit = 100) =>
  getDb()
    .select()
    .from(schema.auditEvents)
    .where(eq(schema.auditEvents.companyId, companyId))
    .orderBy(desc(schema.auditEvents.id))
    .limit(limit)
    .all();
