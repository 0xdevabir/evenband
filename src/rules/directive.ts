/**
 * Values taken from Directive (EU) 2023/970, read on EUR-Lex on 2026-12-25.
 * Every legal number the app uses lives here with its article. Components must not type their own.
 */
export const DIRECTIVE_URL = "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32023L0970";
export const DIRECTIVE_READ_ON = "2026-12-25";

/** Article 10(1)(a): "a difference in the average pay level ... of at least 5 %". */
export const JOINT_ASSESSMENT_THRESHOLD_BPS = 500;
/** Article 10(1)(c): six months from the date the pay report was submitted. */
export const REMEDY_MONTHS = 6;
/** Article 7(4): a reply within two months of the request. */
export const INFO_REPLY_MONTHS = 2;

/** Article 9(2)-(5): who reports, and when. */
export const REPORTING_TIERS = [
  { min: 250, firstReport: "2027-06-07", everyYears: 1, article: "Article 9(2)" },
  { min: 150, firstReport: "2027-06-07", everyYears: 3, article: "Article 9(3)" },
  { min: 100, firstReport: "2031-06-07", everyYears: 3, article: "Article 9(4)" },
] as const;

/** Recital 21: examples of pay beyond the basic wage. */
export const VARIABLE_PAY_EXAMPLES = [
  "bonuses",
  "overtime compensation",
  "travel facilities",
  "housing and food allowances",
  "compensation for attending training",
  "payments in the case of dismissal",
  "statutory sick pay",
  "statutory required compensation",
  "occupational pensions",
];

/** Article 10(2): what a joint pay assessment covers. */
export const JOINT_ASSESSMENT_POINTS = [
  { key: "a", text: "The proportion of female and male workers in each category." },
  { key: "b", text: "Average female and male pay levels, and complementary or variable components, for each category." },
  { key: "c", text: "Any differences in average pay levels between female and male workers in each category." },
  { key: "d", text: "The reasons for those differences, on objective, gender-neutral criteria, if any, as established jointly by the workers' representatives and the employer." },
  { key: "e", text: "The proportion of female and male workers whose pay improved after returning from maternity, paternity, parental or carers' leave, if such an improvement occurred in the category while they were on leave." },
  { key: "f", text: "Measures to address differences in pay if they are not justified on objective, gender-neutral criteria." },
  { key: "g", text: "An evaluation of how well measures from earlier joint pay assessments worked." },
];

/** What else has to happen around a report. */
export const REPORT_CHECKLIST = [
  { article: "Article 9(6)", text: "Management confirms the figures are accurate, after consulting workers' representatives. The representatives can see the method used." },
  { article: "Article 9(7)", text: "Measures (a) to (g) go to the national authority. You may publish (a) to (f) on your website or in another way." },
  { article: "Article 9(9)", text: "Measure (g) goes to all workers and to their representatives. The labour inspectorate and the equality body get it on request, with the previous four years if available." },
  { article: "Article 9(10)", text: "Workers, representatives, the inspectorate and the equality body can ask for more detail and get a substantiated reply. Differences that are not justified are remedied within a reasonable time." },
];
