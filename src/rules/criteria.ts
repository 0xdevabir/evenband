import type { Criterion } from "./settings.ts";

/** Article 4(4) names the four criteria. The levels below are EvenBand's own wording and can be debated. */
export const CRITERIA_TEXT: Record<Criterion, { label: string; covers: string; levels: [string, string, string, string, string] }> = {
  skills: {
    label: "Skills",
    covers: "Knowledge, training and practice, and skills with people.",
    levels: [
      "Learned on the job in a few days. Everyday contact with colleagues.",
      "Some weeks of training. Clear, polite contact with colleagues or customers.",
      "A trade, a vocational qualification or about two years of practice. Listens, explains and solves routine problems with people.",
      "A degree or long practical experience. Advises, negotiates or coordinates people from several teams.",
      "Expert knowledge. Mediates, persuades or leads through complex or sensitive situations.",
    ],
  },
  effort: {
    label: "Effort",
    covers: "Physical, mental and emotional effort. All three count.",
    levels: [
      "Light work at a steady pace. Calm contact with people.",
      "Some standing, lifting or concentration. Now and then a difficult conversation.",
      "Regular lifting, repeated movements or long concentration, or regular contact with upset or demanding people.",
      "Sustained effort of one kind, or several at once: heavy work, tight deadlines, many interruptions, caring for people in distress.",
      "Very high physical, mental or emotional effort for most of the working day.",
    ],
  },
  responsibility: {
    label: "Responsibility",
    covers: "For people, wellbeing, safety, money, equipment, information and results.",
    levels: [
      "Own tasks, checked by others. Mistakes are found quickly.",
      "Own area, equipment or customer contact. Mistakes cost some time or money.",
      "A process, the wellbeing of clients, confidential information, or guiding new colleagues.",
      "A team, a large budget or the safety of others. Decisions have effects for months.",
      "A department or the whole organisation. Decisions are hard to reverse.",
    ],
  },
  conditions: {
    label: "Working conditions",
    covers: "Surroundings, working hours and risk, including rude or aggressive behaviour from others.",
    levels: [
      "Comfortable surroundings and predictable hours.",
      "Some noise, cold, dirt or travel, or an occasional evening or weekend.",
      "Regular shifts, noise, heat, cold or outdoor work, or regular rude behaviour from others.",
      "Often unpleasant or risky, with protective equipment or night work.",
      "Constant exposure to serious risk or strain, even with protection.",
    ],
  },
};

export const EIGE_URL = "https://eige.europa.eu/gender-mainstreaming/toolkits/gender-neutral-job-evaluation";
export const MIN_OVERRIDE_REASON = 20;
