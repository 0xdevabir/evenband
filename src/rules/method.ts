/** The seven measures of Article 9(1), and how EvenBand works each one out. Used by the report and the method page. */
export const MEASURES = [
  { letter: "a", title: "Gender pay gap", how: "Each person's pay is divided by their own paid hours. The averages of women and of men are compared: (men's average - women's average) / men's average x 100." },
  { letter: "b", title: "Gap in variable pay", how: "The same formula as (a), using variable pay per hour only." },
  { letter: "c", title: "Median gender pay gap", how: "The same comparison with the middle woman and the middle man, sorted by hourly pay. With an even number of people, the mean of the middle two." },
  { letter: "d", title: "Median gap in variable pay", how: "The same formula as (c), using variable pay per hour only." },
  { letter: "e", title: "Who receives variable pay", how: "Women with any variable pay as a share of all women, and the same for men." },
  { letter: "f", title: "Women and men in each pay quarter", how: "Everyone sorted by hourly pay and cut into four groups of equal size." },
  { letter: "g", title: "Gap by category of workers", how: "The same formula as (a) inside each category of workers doing equal work or work of equal value, for total, basic and variable pay." },
] as const;
export type MeasureLetter = (typeof MEASURES)[number]["letter"];
export const measureInfo = (letter: MeasureLetter) => MEASURES.find((m) => m.letter === letter)!;

export const QUARTER_NAMES = ["Lowest paid quarter", "Lower middle quarter", "Upper middle quarter", "Highest paid quarter"] as const;
