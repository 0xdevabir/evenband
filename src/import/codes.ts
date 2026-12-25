import { toCsv } from "./csv.ts";

/** The same ID always gets the same code, so duplicate IDs are still caught afterwards. */
export function assignCodes(ids: string[]): Map<string, string> {
  const codes = new Map<string, string>();
  for (const id of ids) {
    if (id && !codes.has(id)) codes.set(id, `W-${String(codes.size + 1).padStart(4, "0")}`);
  }
  return codes;
}

export const keyFile = (codes: Map<string, string>) =>
  toCsv([["code", "worker_id"], ...[...codes].map(([id, code]) => [code, id])]);
