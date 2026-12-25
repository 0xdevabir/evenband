import { INFO_REPLY_MONTHS, JOINT_ASSESSMENT_THRESHOLD_BPS, REMEDY_MONTHS } from "./directive.ts";
import type { Settings } from "./settings.ts";

export type LimitedKey = "flagThresholdBps" | "remedyMonths" | "infoReply";

/** Two months can be as short as 59 days, so a longer day count may run past the Directive's limit. */
const TWO_MONTHS_IN_DAYS = 59;

const versus = (value: number, limit: number) => (value > limit ? "looser" : value < limit ? "stricter" : "directive");

/** How a setting compares with the figure in the Directive. */
export function againstDirective(s: Pick<Settings, LimitedKey>, key: LimitedKey): "directive" | "looser" | "stricter" {
  if (key === "flagThresholdBps") return versus(s.flagThresholdBps, JOINT_ASSESSMENT_THRESHOLD_BPS);
  if (key === "remedyMonths") return versus(s.remedyMonths, REMEDY_MONTHS);
  return s.infoReply.unit === "months" ? versus(s.infoReply.value, INFO_REPLY_MONTHS) : s.infoReply.value > TWO_MONTHS_IN_DAYS ? "looser" : "stricter";
}

/** Shown next to a value that is looser than the Directive. It never blocks saving. */
export const LOOSE_TEXT: Record<LimitedKey, string> = {
  flagThresholdBps: "The Directive says at least 5% (Article 10(1)(a)). With a higher line, EvenBand will not flag gaps that the Directive counts.",
  remedyMonths: "The Directive gives six months from the date the report was submitted (Article 10(1)(c)). Check that your national law allows longer.",
  infoReply: "The Directive says within two months of the request (Article 7(4)). Check that your national law allows longer.",
};
