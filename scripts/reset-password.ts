/**
 * Sets a new password for an account and signs it out everywhere.
 *   pnpm reset-password you@example.eu
 * The new password is read from standard input, so it does not end up in your shell history.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import Database from "better-sqlite3";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/server/password.ts";

const email = process.argv[2]?.trim().toLowerCase();
const file = path.resolve(process.env.DATABASE_PATH || "./data/evenband.db");

function stop(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!email) stop("Usage: pnpm reset-password you@example.eu");
if (!existsSync(file)) stop(`No database at ${file}. Set DATABASE_PATH if it lives elsewhere.`);

const db = new Database(file);
const user = db.prepare("select id from users where email = ? and is_demo = 0").get(email) as { id: string } | undefined;
if (!user) stop("No account uses that email.");

const lines = createInterface({ input: process.stdin, output: process.stdout });
const password = await lines.question(`New password (${MIN_PASSWORD_LENGTH} characters or more): `);
lines.close();
if (password.length < MIN_PASSWORD_LENGTH) stop(`Use ${MIN_PASSWORD_LENGTH} characters or more. Nothing was changed.`);

const hash = await hashPassword(password);
db.transaction(() => {
  db.prepare("update users set password_hash = ? where id = ?").run(hash, user.id);
  db.prepare("delete from sessions where user_id = ?").run(user.id);
})();
console.log("Password changed. Sign in again with the new one.");
