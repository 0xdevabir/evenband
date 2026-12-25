import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db/client";
import { MAX_BAND } from "@/engine/scoring";
import { MIN_OVERRIDE_REASON } from "@/rules/criteria";
import { CRITERIA, settingsSchema } from "@/rules/settings";
import { audit } from "./audit";
import { saveSettings, type Company, type Dataset } from "./companies";

const level = z.number().int().min(1).max(5).nullable();

export const groupingInput = z.object({
  weights: settingsSchema.shape.criteriaWeights.unwrap(),
  weightsReason: z.string().trim().max(1000, "Use 1,000 characters or fewer."),
  bandWidth: z.number("Enter a band width.").int("Enter a whole number of points.").min(20, "Use at least 20 points.").max(200, "Use at most 200 points."),
  jobs: z
    .array(
      z
        .object({
          id: z.string(),
          skills: level,
          effort: level,
          responsibility: level,
          conditions: level,
          overrideBand: z.number().int().min(1).max(MAX_BAND).nullable(),
          overrideReason: z.string().trim().max(1000, "Use 1,000 characters or fewer."),
        })
        .refine((j) => j.overrideBand === null || j.overrideReason.length >= MIN_OVERRIDE_REASON, {
          path: ["overrideReason"],
          message: `Say why the job moves, in at least ${MIN_OVERRIDE_REASON} characters.`,
        }),
    )
    .max(5000),
})
  .refine((g) => CRITERIA.every((c) => g.weights[c] === 25) || g.weightsReason.length >= MIN_OVERRIDE_REASON, {
    path: ["weightsReason"],
    message: `Say why the weights are not equal, in at least ${MIN_OVERRIDE_REASON} characters.`,
  });

export type GroupingInput = z.infer<typeof groupingInput>;

/** Saves levels, moves and weights together. A job ID from another dataset changes nothing. */
export function saveGrouping(company: Company, dataset: Dataset, userId: string, input: GroupingInput) {
  getDb().transaction((tx) => {
    for (const { id, overrideReason, ...job } of input.jobs) {
      tx.update(schema.jobs)
        .set({ ...job, overrideReason: job.overrideBand === null ? null : overrideReason })
        .where(and(eq(schema.jobs.id, id), eq(schema.jobs.datasetId, dataset.id)))
        .run();
    }
    saveSettings(company, { criteriaWeights: input.weights, weightsReason: input.weightsReason, bandWidth: input.bandWidth });
    audit(company.id, userId, "grouping", `Job grouping saved, ${input.jobs.length} job titles changed`);
  });
}
