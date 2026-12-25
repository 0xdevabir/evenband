import "server-only";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";

type Db = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const store = globalThis as unknown as { __evenbandDb?: Db };

function open(): Db {
  const file = path.resolve(/* turbopackIgnore: true */ process.env.DATABASE_PATH || "./data/evenband.db");
  const dir = path.dirname(file);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 });
  // Create the file ourselves so it is private from the first byte. WAL files copy its mode.
  if (!existsSync(file)) closeSync(openSync(file, "a", 0o600));
  chmodSync(file, 0o600);

  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("secure_delete = ON");
  const db = drizzle(sqlite, { schema }) as Db;
  sqlite.pragma("foreign_keys = OFF");
  migrate(db, { migrationsFolder: path.join(/* turbopackIgnore: true */ process.cwd(), "src/db/migrations") });
  sqlite.pragma("foreign_keys = ON");
  return db;
}

/** Opened on first use, so a build never touches the database. */
export function getDb(): Db {
  return (store.__evenbandDb ??= open());
}

/** After a delete: push the change out of the write-ahead log so old rows are not left in it. */
export function flushDeletes(): void {
  getDb().$client.pragma("wal_checkpoint(TRUNCATE)");
}

export { schema };
