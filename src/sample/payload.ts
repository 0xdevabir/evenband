import { assignCodes } from "../import/codes.ts";
import { parseCsv, toCsv } from "../import/csv.ts";
import { suggestMapping } from "../import/mapping.ts";
import { buildPayload } from "../import/payload.ts";
import type { ImportPayload } from "../import/validate.ts";
import { SAMPLE_HEADER, SAMPLE_PERIOD, sampleRows } from "./generate.ts";

/** The sample file, put through the same steps as a real import. */
export function samplePayload(): ImportPayload {
  const csv = parseCsv(toCsv([[...SAMPLE_HEADER], ...sampleRows()]));
  return buildPayload(
    csv,
    suggestMapping(csv.headers),
    {
      ...SAMPLE_PERIOD, label: "2026", currency: "EUR", categoryNote: "",
      numberFormat: "dot", dateFormat: "iso", genderMap: { F: "F", M: "M" },
    },
    assignCodes(csv.rows.map((r) => r.cells[0]!)),
  );
}
