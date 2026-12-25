export type FieldKey =
  | "code" | "sex" | "jobTitle" | "base" | "variable" | "hours" | "weeklyHours" | "category"
  | "startDate" | "endDate" | "unpaidHours" | "overtimeHours" | "location" | "performance" | "currency";

export interface FieldInfo {
  key: FieldKey;
  label: string;
  help: string;
  required?: boolean;
  words: RegExp;
}

/** Order matters: the first field whose words match a header is suggested. */
export const FIELDS: FieldInfo[] = [
  { key: "code", label: "Worker ID", help: "One per person", required: true, words: /^(worker|employee|staff|person|personnel)?\s?(id|code|no|nr|number|nummer)$|^(matricola|matricule|osobne cislo)$/ },
  { key: "sex", label: "Gender", help: "You say what each value means", required: true, words: /^(gender|sex|geschlecht|sexe|sexo|sesso|genere|pohlavie|pohlavi|plec|kon|geslacht|genre|genero)$/ },
  { key: "jobTitle", label: "Job title", help: "Jobs are grouped, not people", required: true, words: /^(job|job title|title|position|role|job name|position name|funktion|stelle|poste|puesto|mansione|pozicia|pozice|stanowisko|functie|cargo)$/ },
  { key: "base", label: "Basic pay", help: "Gross, for the whole period", required: true, words: /^(basic|base)( pay| salary| wage)?( eur| gross)?$|^(salary|grundgehalt|salaire de base|salario base|zakladna mzda|zakladni mzda)$/ },
  { key: "weeklyHours", label: "Weekly hours", help: "Contracted hours per week", words: /week(ly)?.*hours|hours.*week|wochenstunden|heures.*semaine/ },
  { key: "unpaidHours", label: "Unpaid absence hours", help: "Taken off the paid hours", words: /(unpaid|absence).*hours|hours.*(unpaid|absence)/ },
  { key: "overtimeHours", label: "Overtime hours", help: "Used only if your settings count overtime", words: /overtime.*hours|hours.*overtime|uberstunden/ },
  { key: "hours", label: "Hours in the period", help: "Contracted hours for the whole period", words: /^(paid |contracted |contract )?hours( in (the )?period| worked)?$|^stunden$/ },
  { key: "variable", label: "Variable pay", help: "Bonuses and extras. You can use several columns", words: /bonus|variable|allowance|commission|premium|praemie|pramie|prime|supplement|overtime pay|benefit/ },
  { key: "category", label: "Category of equal work", help: "Only if you already have one", words: /^(category|pay group|pay grade|grade|worker category|kategorie|kategoria)$/ },
  { key: "startDate", label: "Start date", help: "First day of employment", words: /^(start|hire|entry|joined).*(date)?$|^eintritt/ },
  { key: "endDate", label: "End date", help: "Last day, if the person left", words: /^(end|leave|leaving|exit|termination) ?(date)?$|^austritt/ },
  { key: "location", label: "Location", help: "Site or office", words: /^(location|site|office|plant|standort|lieu)$/ },
  { key: "performance", label: "Performance rating", help: "Lets you check whether it explains a gap", words: /performance|rating|appraisal/ },
  { key: "currency", label: "Currency", help: "One currency per file", words: /^(currency|wahrung|devise|mena)$/ },
];

export const fieldLabel = (key: FieldKey) => FIELDS.find((f) => f.key === key)!.label;

/** jobTitle, job_title and JOB TITLE all become "job title". */
const normalise = (header: string) =>
  header
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const PERSONAL =
  /\b(name|names|firstname|lastname|surname|forename|fullname|vorname|nachname|nom|prenom|nombre|apellidos?|nome|cognome|meno|priezvisko|jmeno|prijmeni|imie|nazwisko|naam|achternaam|voornaam|e ?mail|mail|phone|telephone|telefon|mobile|handy|address|adresse|adresa|street|postcode|zip|birth|birthday|birthdate|dob|geburtsdatum|geburtstag|naissance|iban|bic|bank|account|konto|tax (?:id|no|nr|number|code|reference)|tin|steuer(?:id|nummer)?|ssn|bsn|nif|nie|dni|pesel|passport|national (?:id|no|nr|number|insurance)|social security|sozialversicherung(?:snummer)?|codice fiscale|rodne cislo)\b/;
const ABOUT_WORK = /\b(job|position|role|site|department|location|currency|category|band|grade|allowance|bonus)\b/;

/** Columns that identify a person never leave the browser. */
export function isPersonal(header: string, values: string[] = []): boolean {
  const h = normalise(header);
  if (PERSONAL.test(h) && !ABOUT_WORK.test(h)) return true;
  const filled = values.filter(Boolean).slice(0, 50);
  const count = (pattern: RegExp) => filled.filter((v) => pattern.test(v)).length;
  return (
    filled.length > 0 &&
    (count(/^\S+@\S+\.\S+$/) > filled.length / 2 || count(/^[A-Z]{2}\d{2}[A-Z0-9 ]{11,}$/) > filled.length / 2)
  );
}

export type ColumnUse = FieldKey | "skip" | "blocked";

export function suggestMapping(headers: string[], values: (column: number) => string[] = () => []): ColumnUse[] {
  const taken = new Set<FieldKey>();
  return headers.map((header, i) => {
    if (isPersonal(header, values(i))) return "blocked";
    const h = normalise(header);
    const field = FIELDS.find((f) => f.words.test(h) && (f.key === "variable" || !taken.has(f.key)));
    if (!field) return "skip";
    taken.add(field.key);
    return field.key;
  });
}

/** Required fields that no column fills yet. */
export function missingFields(uses: ColumnUse[]): string[] {
  const missing = FIELDS.filter((f) => f.required && !uses.includes(f.key)).map((f) => f.label);
  if (!uses.includes("hours") && !uses.includes("weeklyHours")) missing.push("Hours in the period or Weekly hours");
  return missing;
}
