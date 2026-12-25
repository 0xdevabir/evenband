import { flagCategory } from "../engine/flags.ts";
import { paidHours, yearlyHours } from "../engine/hours.ts";
import { computeMeasures, payWorkers } from "../engine/measures.ts";
import { bandFor, jobPoints } from "../engine/scoring.ts";
import { companyAverages } from "../engine/simulate.ts";
import { validateImport } from "../import/validate.ts";
import { defaultSettings } from "../rules/settings.ts";
import { SAMPLE_JOBS, SAMPLE_PERIOD } from "./generate.ts";
import { samplePayload } from "./payload.ts";

/** The category on the landing page: flagged, and no factor explains it. */
export const SHOWN_BAND = "3";

function work() {
  const settings = defaultSettings();
  const { workers } = validateImport(samplePayload());
  const jobs = new Map(workers.map((w) => [w.code, w.jobTitle]));
  const { paid } = payWorkers(
    workers.map((w) => ({
      ...w,
      id: w.code,
      hoursHundredths: paidHours(w, SAMPLE_PERIOD, settings.hoursBasis),
      yearlyHoursHundredths: w.weeklyHoursH === null ? null : yearlyHours(w.weeklyHoursH),
      categoryKey: String(bandFor(jobPoints(SAMPLE_JOBS[w.jobTitle]!, settings.criteriaWeights), settings.bandWidth)),
    })),
  );
  const measures = computeMeasures(paid, settings);
  return {
    settings,
    measures,
    company: companyAverages(paid),
    flagged: measures.categories.filter((c) => flagCategory(c, settings).flagged).length,
    people: paid
      .filter((w) => w.categoryKey === SHOWN_BAND)
      .map((w) => ({
        id: w.id, code: w.id, job: jobs.get(w.id)!, sex: w.sex, baseTicks: w.baseTicks, varTicks: w.varTicks, totalTicks: w.totalTicks,
        hoursHundredths: w.hoursHundredths, yearlyHoursHundredths: w.yearlyHoursHundredths,
      })),
  };
}

let done: ReturnType<typeof work> | undefined;
/** The sample company, worked out by the same engine as real files. It never changes, so once is enough. */
export const sampleResults = () => (done ??= work());
