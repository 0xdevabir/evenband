/** Writes the sample CSV. Run with: pnpm sample */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { toCsv } from "../src/import/csv.ts";
import { SAMPLE_HEADER, sampleRows } from "../src/sample/generate.ts";

writeFileSync(
  path.join(import.meta.dirname, "../public/sample/evenband-sample-2026.csv"),
  toCsv([[...SAMPLE_HEADER], ...sampleRows()]),
);
console.log("Wrote public/sample/evenband-sample-2026.csv");
