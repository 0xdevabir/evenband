import type { FlagStatus } from "../engine/flags.ts";
import type { Disclosure } from "../engine/privacy.ts";

/** "Reason recorded", never "Justified": EvenBand cannot judge a reason. */
export const STATUS_TEXT: Record<FlagStatus, string> = {
  needs_review: "Needs review",
  reason_recorded: "Reason recorded",
  remedy_planned: "Remedy planned",
  remedied: "Remedied",
  joint_assessment_likely: "Joint assessment likely",
};

export const NO_COMPARISON =
  "No comparison possible in this group, because only one sex is in it. That does not settle the question: Article 19 lets a worker rely on other evidence, such as pay under the same collective agreement or a comparison with someone who worked here at another time.";

export const SMALL_GROUP_TEXT: Record<Exclude<Disclosure, "show">, string> = {
  blocked:
    "Averages here could show what one person earns. The worker version of the report and the reply letters wait until you choose the small-group rule for your country.",
  restricted: "Averages here could show what one person earns. The worker version and the reply letters leave them out and name who can be asked instead.",
  warn: "Averages here could show what one person earns. Your setting says national law does not let you hold them back, so letters include them.",
};
