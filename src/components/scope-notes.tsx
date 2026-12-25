import { reportingScope } from "@/engine/scope";
import { countryName, countryNote, NOTES_CHECKED_ON } from "@/rules/countries";
import { formatDate, plural } from "./format";

const every = (years: number) => (years === 1 ? "every year" : `every ${years} years`);

export function ReportingLine({ headcount }: { headcount: number }) {
  const scope = reportingScope(headcount);
  if (!scope.duty) {
    return (
      <p>
        The Directive sets no reporting duty for an employer with {plural(headcount, "worker")}. National law may still
        require a report (Article 9(5)), and workers can ask about pay whatever the size of the company (Article 7).
      </p>
    );
  }
  return (
    <p>
      For {plural(headcount, "worker")}, the Directive says the first report is due by{" "}
      <strong>{formatDate(scope.firstReport)}</strong>, then {every(scope.everyYears)} ({scope.article}). It covers the
      previous calendar year.
    </p>
  );
}

export function CountryNoteBlock({ country }: { country: string }) {
  const note = countryNote(country);
  const name = countryName(country);
  if (!note) {
    return (
      <div className="note">
        <p className="font-semibold">{name}</p>
        <p>We have no checked note for this country. Look up the national law before you rely on the dates above.</p>
      </div>
    );
  }
  return (
    <div className="note">
      <p className="font-semibold">{name}: {note.state.charAt(0).toLowerCase() + note.state.slice(1)}</p>
      <p>{note.note}</p>
      <p className="hint mt-1">
        Checked {formatDate(NOTES_CHECKED_ON)}, secondary source, not checked against the national law. From{" "}
        {note.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " and "}
            <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>
          </span>
        ))}
        . No setting was changed because of this note.
      </p>
    </div>
  );
}
