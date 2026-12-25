import { statSync } from "node:fs";
import { expect, test } from "vitest";
import { getDb } from "@/db/client";

test("a new database is migrated, private to the owner, and wipes deleted rows", () => {
  const sqlite = getDb().$client;
  const tables = sqlite.prepare("select name from sqlite_master where type = 'table'").pluck().all();
  expect(tables).toEqual(expect.arrayContaining(["users", "workers", "snapshots", "audit_events"]));
  expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
  expect(sqlite.pragma("secure_delete", { simple: true })).toBe(1);
  expect(statSync(process.env.DATABASE_PATH!).mode & 0o777).toBe(0o600);
});
