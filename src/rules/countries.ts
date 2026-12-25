/**
 * National notes from law and advisory firm summaries, read on 2026-12-25.
 * They were NOT checked against national statutes, and they never change a setting.
 */
export const NOTES_CHECKED_ON = "2026-12-25";

const EVERSHEDS = {
  name: "Eversheds Sutherland, September 2026",
  url: "https://www.eversheds-sutherland.com/en/united-kingdom/insights/eu-pay-transparency-directive-snapshot-update-september-2026",
};
const MAZARS = {
  name: "Forvis Mazars",
  url: "https://www.forvismazars.com/pl/en/insights/blog/articles-opinions/pay-transparency-in-the-eu",
};
const MAZARS_SK = {
  name: "Forvis Mazars Slovakia",
  url: "https://www.forvismazars.com/sk/en/insights/latest-news-and-press-releases/ministry-publishes-methodology-on-equal-pay",
};

export interface CountryNote {
  state: string;
  note: string;
  sources: { name: string; url: string }[];
}

export const COUNTRIES: { code: string; name: string }[] = [
  { code: "AT", name: "Austria" },
  { code: "BE", name: "Belgium" },
  { code: "BG", name: "Bulgaria" },
  { code: "HR", name: "Croatia" },
  { code: "CY", name: "Cyprus" },
  { code: "CZ", name: "Czechia" },
  { code: "DK", name: "Denmark" },
  { code: "EE", name: "Estonia" },
  { code: "FI", name: "Finland" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "GR", name: "Greece" },
  { code: "HU", name: "Hungary" },
  { code: "IE", name: "Ireland" },
  { code: "IT", name: "Italy" },
  { code: "LV", name: "Latvia" },
  { code: "LT", name: "Lithuania" },
  { code: "LU", name: "Luxembourg" },
  { code: "MT", name: "Malta" },
  { code: "NL", name: "Netherlands" },
  { code: "PL", name: "Poland" },
  { code: "PT", name: "Portugal" },
  { code: "RO", name: "Romania" },
  { code: "SK", name: "Slovakia" },
  { code: "SI", name: "Slovenia" },
  { code: "ES", name: "Spain" },
  { code: "SE", name: "Sweden" },
];

const firms = [EVERSHEDS, MAZARS];

const NOTES: Record<string, CountryNote> = {
  SK: {
    state: "In force since 7 June 2026",
    note: "The first report is reported as due by 7 June 2027 for 150 or more workers, covering 1 August to 31 December 2026, so check the period in your settings. Later reports are reported as due on 15 April. Requests for average pay are reported as starting in 2028.",
    sources: [EVERSHEDS, MAZARS_SK],
  },
  IT: {
    state: "In force since 7 June 2026",
    note: "\"Pay level\" for reporting is reported as narrower than in the Directive. Collective agreements are the main reference for categories.",
    sources: firms,
  },
  LT: { state: "In force", note: "Employers send data to Sodra, which calculates the figures.", sources: firms },
  MT: { state: "In force since 7 June 2026", note: "One source gives an 8-day reply time for information requests. Check it.", sources: firms },
  GR: { state: "In force since 6 July 2026", note: "Reporting is reported to apply from 1 November 2026. Check it.", sources: firms },
  ES: { state: "Unclear", note: "Sources conflict on whether the Directive is fully enacted. The draft uses 50 or more workers.", sources: firms },
  CZ: { state: "Draft", note: "First reports are expected in 2028.", sources: firms },
  DK: { state: "Draft", note: "First reports are expected on 1 September 2028, prepared by Statistics Denmark.", sources: firms },
  NL: { state: "Draft", note: "First reports are expected on 7 June 2028. The planned start of 1 January 2027 will be missed.", sources: firms },
  PL: { state: "Partly enacted", note: "The draft has a 30-day reply time for information requests.", sources: firms },
  RO: { state: "Draft", note: "A 30-day reply time is reported (one source says working days), and 90 working days to remedy.", sources: firms },
  FR: { state: "Draft", note: "The draft covers employers with 50 or more workers.", sources: firms },
  PT: { state: "Draft", note: "The draft covers employers with 50 or more workers.", sources: firms },
  DE: { state: "No draft published", note: "No draft law had been published when we checked.", sources: firms },
};

export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
export const countryNote = (code: string): CountryNote | null => NOTES[code] ?? null;
