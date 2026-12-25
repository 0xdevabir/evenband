"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { formatDate, plural } from "@/components/format";
import { assignCodes, keyFile } from "@/import/codes";
import { parseCsv, toCsv, type ParsedCsv } from "@/import/csv";
import { FIELDS, missingFields, suggestMapping, type ColumnUse, type FieldKey } from "@/import/mapping";
import { detectDateFormat, detectNumberFormat, type DateFormat, type DetectedNumbers, type NumberFormat } from "@/import/numbers";
import { buildPayload } from "@/import/payload";
import { importSchema, MAX_FILE_BYTES, MAX_ROWS, validateImport, type ImportCheck, type ImportPayload, type Issue } from "@/import/validate";

const NUMERIC: FieldKey[] = ["base", "variable", "hours", "weeklyHours", "unpaidHours", "overtimeHours"];
const GENDER_GUESS: Record<string, "F" | "M"> = { f: "F", female: "F", woman: "F", m: "M", male: "M", man: "M" };
const DELIMITER_NAME: Record<string, string> = { ",": "commas", ";": "semicolons", "\t": "tabs" };

interface Loaded {
  fileName: string;
  csv: ParsedCsv;
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportFlow(props: { companyId: string; periodStart: string; periodEnd: string; retentionDays: number }) {
  const [file, setFile] = useState<Loaded | null>(null);
  return (
    <>
      <p className="note measure mt-4">
        Use this data only to prepare and check equal pay. That is the limit the Directive sets in Article 12(2). The file
        is read here in your browser. Only the columns you choose are sent, and the file itself is never uploaded.
      </p>
      {file ? (
        <MapAndCheck key={file.fileName + file.csv.rows.length} {...props} file={file} onReset={() => setFile(null)} />
      ) : (
        <ChooseFile onLoad={setFile} />
      )}
    </>
  );
}

function ChooseFile({ onLoad }: { onLoad: (file: Loaded) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function read(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > MAX_FILE_BYTES) return setError("This file is larger than 5 MB. Remove columns you do not need, or split it.");
    if (/\.(xlsx?|ods|numbers)$/i.test(file.name)) return setError("This is a spreadsheet file. Open it and save it as CSV (UTF-8), then choose the CSV.");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    } catch {
      return setError("This file is not saved as UTF-8, so letters with accents would be lost. Save it as \"CSV UTF-8\" and choose it again.");
    }
    const csv = parseCsv(text);
    if (csv.headers.length < 2 || csv.rows.length === 0) return setError("No table was found. The first row needs column names, with one worker in each row below.");
    if (csv.rows.length > MAX_ROWS) return setError(`This file has ${plural(csv.rows.length, "row")}. Import ${MAX_ROWS.toLocaleString("en-GB")} or fewer at a time.`);
    onLoad({ fileName: file.name, csv });
  }

  return (
    <section className="mt-8">
      <h2>Choose the file</h2>
      <div
        className={`mt-4 border-2 border-dashed px-5 py-10 text-center ${over ? "border-primary bg-band" : "border-edge bg-surface"}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]); }}
      >
        <input
          ref={input}
          type="file"
          accept=".csv,.txt,.tsv,text/csv"
          className="sr-only"
          id="payroll-file"
          tabIndex={-1}
          aria-label="Payroll CSV file"
          onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }}
        />
        <button type="button" className="btn btn-main" onClick={() => input.current?.click()}>Choose a CSV file</button>
        <p className="hint mt-3">or drop it here. Up to {MAX_ROWS.toLocaleString("en-GB")} workers and 5 MB.</p>
      </div>
      <div aria-live="assertive">{error && <p className="note note-flag mt-4">{error}</p>}</div>
      <h3 className="mt-10">What the file needs</h3>
      <p className="measure mt-2">
        One row per worker, with pay added up for the whole period.{" "}
        <a href="/sample/evenband-sample-2026.csv" download>Download the sample file</a> to see an example with 180
        fictional workers.
      </p>
      <div className="scroll-x mt-4">
        <table className="ledger">
          <thead><tr><th>Column</th><th>Needed</th><th>Notes</th></tr></thead>
          <tbody>
            {FIELDS.map((f) => (
              <tr key={f.key}>
                <td className="font-semibold">{f.label}</td>
                <td>{f.required ? "Yes" : f.key === "hours" || f.key === "weeklyHours" ? "One of the two hours columns" : "Optional"}</td>
                <td>{f.help}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

type Options = Omit<ImportPayload, "rows" | "numberFormat" | "dateFormat">;

const NUMBER_REASON: Record<DetectedNumbers["reason"], string> = {
  clear: "Filled in from the file. Check it against the values above.",
  no_separators: "Your file has whole numbers only, so either choice works.",
  unclear: "Values such as 1.234 or 1,234 can be read both ways, so please choose.",
  mixed: "The file mixes both formats. Choose one, then correct the rows listed as errors.",
};

function MapAndCheck({
  companyId, periodStart, periodEnd, retentionDays, file, onReset,
}: {
  companyId: string; periodStart: string; periodEnd: string; retentionDays: number; file: Loaded; onReset: () => void;
}) {
  const { csv } = file;
  const router = useRouter();
  const valuesOf = (column: number) => csv.rows.map((r) => r.cells[column] ?? "");
  const [uses, setUses] = useState<ColumnUse[]>(() => suggestMapping(csv.headers, valuesOf));
  const [numberChoice, setNumberChoice] = useState<NumberFormat | null>(null);
  const [dateChoice, setDateChoice] = useState<DateFormat | null>(null);
  const [genders, setGenders] = useState<Record<string, "F" | "M" | "X" | "">>({});
  const [useCodes, setUseCodes] = useState(true);
  const [options, setOptions] = useState<Options>({
    label: periodStart.slice(0, 4) === periodEnd.slice(0, 4) ? periodStart.slice(0, 4) : `${periodStart.slice(0, 4)}-${periodEnd.slice(0, 4)}`,
    periodStart,
    periodEnd,
    currency: "EUR",
    categoryNote: "",
    genderMap: {},
  });
  const [checked, setChecked] = useState<{ payload: ImportPayload; result: ImportCheck; codes: Map<string, string> | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const top = useRef<HTMLHeadingElement>(null);

  const has = (key: FieldKey) => uses.includes(key);
  const numbers = useMemo(
    () => detectNumberFormat(uses.flatMap((u, i) => (NUMERIC.includes(u as FieldKey) ? csv.rows.map((r) => r.cells[i] ?? "") : []))),
    [uses, csv],
  );
  const dates = useMemo(
    () => detectDateFormat(uses.flatMap((u, i) => (u === "startDate" || u === "endDate" ? csv.rows.map((r) => r.cells[i] ?? "") : []))),
    [uses, csv],
  );
  const numberFormat = numberChoice ?? numbers.format;
  const dateFormat = dateChoice ?? dates.format;
  const genderValues = useMemo(() => {
    const column = uses.indexOf("sex");
    if (column < 0) return [];
    const counts = new Map<string, number>();
    for (const r of csv.rows) {
      const v = (r.cells[column] ?? "").replace(/\s+/g, " ");
      if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 30);
  }, [uses, csv]);
  const genderOf = (value: string) => genders[value] ?? GENDER_GUESS[value.toLowerCase()] ?? "";

  const missing = missingFields(uses);
  const todo = [
    missing.length > 0 && `Choose a column for: ${missing.join(", ")}.`,
    has("sex") && genderValues.some(([v]) => !genderOf(v)) && "Say what every gender value means.",
    !numberFormat && "Choose how numbers are written.",
    (has("startDate") || has("endDate")) && !dateFormat && "Choose how dates are written.",
    has("category") && options.categoryNote.trim().length < 20 && "Describe how the categories were decided (20 characters or more).",
  ].filter((x): x is string => Boolean(x));

  const setUse = (column: number, use: ColumnUse) =>
    setUses((old) => old.map((u, i) => (i === column ? use : u === use && use !== "variable" && use !== "skip" ? "skip" : u)));

  function check() {
    setProblem(null);
    const codes = useCodes ? assignCodes(valuesOf(uses.indexOf("code"))) : null;
    const genderMap = Object.fromEntries(genderValues.map(([v]) => [v, genderOf(v)]).filter(([, g]) => g)) as ImportPayload["genderMap"];
    const parsed = importSchema.safeParse(
      buildPayload(csv, uses, { ...options, genderMap, numberFormat: numberFormat!, dateFormat: dateFormat ?? "iso" }, codes),
    );
    if (!parsed.success) return setProblem(parsed.error.issues[0]?.message ?? "Check the choices above.");
    setChecked({ payload: parsed.data, result: validateImport(parsed.data), codes });
    requestAnimationFrame(() => top.current?.focus());
  }

  async function send() {
    if (!checked) return;
    setSending(true);
    setProblem(null);
    try {
      const response = await fetch(`/api/c/${companyId}/import`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(checked.payload),
      });
      const body = (await response.json()) as { datasetId?: string; categorySource?: string; error?: string };
      if (!response.ok || !body.datasetId) {
        setProblem(body.error ?? "The import did not work. Try again.");
        return setSending(false);
      }
      router.push(`/c/${companyId}/d/${body.datasetId}/${body.categorySource === "file" ? "measures" : "jobs"}`);
    } catch {
      setProblem("The server could not be reached. Nothing was saved. Try again.");
      setSending(false);
    }
  }

  const sent = csv.headers.filter((_, i) => uses[i] !== "skip" && uses[i] !== "blocked");
  const kept = csv.headers.filter((_, i) => uses[i] === "skip" || uses[i] === "blocked");

  if (checked) {
    const { result, codes } = checked;
    const { summary } = result;
    const ok = result.errors.length === 0;
    return (
      <section className="mt-8">
        <h2 ref={top} tabIndex={-1}>{ok ? "Ready to import" : `${plural(result.errors.length, "problem")} to fix`}</h2>
        {ok ? (
          <dl className="mt-5 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            <Fact label="Workers" value={`${summary.women} women, ${summary.men} men${summary.other ? `, ${summary.other} other` : ""}`} />
            <Fact label="Job titles" value={String(summary.jobs)} />
            <Fact
              label="Median hourly pay"
              value={summary.medianHourlyTicks === null ? "None" : `${(summary.medianHourlyTicks / 10_000).toFixed(2)} ${options.currency}. If this looks far too low, basic pay may be monthly.`}
            />
            <Fact label="Period" value={`${formatDate(options.periodStart)} to ${formatDate(options.periodEnd)}`} />
            <Fact label="Columns sent" value={sent.join(", ")} />
            <Fact label="Columns that stay on your computer" value={kept.join(", ") || "None"} />
            <Fact label="Worker IDs" value={codes ? "Replaced with codes. The key is not sent." : "Sent as they are in your file."} />
            <Fact label="Rows deleted after" value={plural(retentionDays, "day")} />
          </dl>
        ) : (
          <p className="measure mt-3">Nothing has been saved. Correct the file and choose it again, or change your choices on the previous screen.</p>
        )}

        {!ok && <IssueTable title="Problems" issues={result.errors} fileName="evenband-problems.csv" />}
        {ok && codes && (
          <div className="mt-8 bg-surface p-5">
            <h3>Save your key file first</h3>
            <p className="measure mt-1">
              It lists which code belongs to which worker ID. EvenBand never receives it, so it cannot be recovered. You need
              it to answer a worker who asks about their pay.
            </p>
            <button className="btn mt-3" type="button" onClick={() => download("evenband-key-keep-private.csv", keyFile(codes))}>Download key file</button>
          </div>
        )}
        {result.warnings.length > 0 && <IssueTable title="Worth checking" issues={result.warnings} fileName="evenband-warnings.csv" />}

        <div aria-live="assertive">{problem && <p className="note note-flag mt-6">{problem}</p>}</div>
        <div className="mt-8 flex flex-wrap gap-3">
          {ok && (
            <button type="button" className="btn btn-main" disabled={sending} onClick={send}>
              {sending ? "Importing..." : `Import ${plural(result.workers.length, "worker")}`}
            </button>
          )}
          <button type="button" className="btn" disabled={sending} onClick={() => setChecked(null)}>Change my choices</button>
          <button type="button" className="btn" disabled={sending} onClick={onReset}>Choose another file</button>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-8">
      <h2 ref={top} tabIndex={-1}>Say what each column is</h2>
      <p className="mt-2">
        {file.fileName}: {plural(csv.rows.length, "row")}, separated by {DELIMITER_NAME[csv.delimiter]}.{" "}
        <button type="button" className="link-btn" onClick={onReset}>Choose another file</button>
      </p>
      <div className="scroll-x mt-5">
        <table className="ledger">
          <thead><tr><th>Column in your file</th><th>First values</th><th>Use as</th></tr></thead>
          <tbody>
            {csv.headers.map((header, i) => {
              const use = uses[i]!;
              return (
                <tr key={i}>
                  <td className="font-semibold">{header}</td>
                  <td className="max-w-56 truncate text-muted">{use === "blocked" ? "Hidden" : csv.rows.slice(0, 3).map((r) => r.cells[i] || "(empty)").join(" | ")}</td>
                  <td className="min-w-52">
                    {use === "blocked" ? (
                      <span>Will not be sent. It looks like personal data.</span>
                    ) : (
                      <select className="input min-h-10! py-1!" aria-label={`Use ${header} as`} value={use} onChange={(e) => setUse(i, e.target.value as ColumnUse)}>
                        <option value="skip">Do not send</option>
                        {FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                      </select>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="mt-5">
        <summary className="font-semibold text-primary">What belongs in variable pay?</summary>
        <div className="measure mt-3 space-y-2">
          <p>
            Recital 21 of the Directive lists bonuses, overtime compensation, travel facilities, housing and food
            allowances, compensation for attending training, payments in the case of dismissal, statutory sick pay,
            statutory required compensation and occupational pensions. Benefits in kind need a money value, and the
            Directive gives no method for setting one.
          </p>
          <p className="hint">
            From law firm summaries, not the official text: benefits every worker gets on identical terms, such as laptops
            or meal vouchers, can be left out (Commission FAQ of 6 August 2026, as reported by Ogletree and L&amp;E Global).
            Severance is named in Recital 21, but a German expert commission would leave it out of reporting. You decide:
            keep a note of what you included.
          </p>
        </div>
      </details>

      <div className="mt-10 grid gap-x-12 gap-y-10 xl:grid-cols-2">
        {has("sex") && (
          <fieldset>
            <legend className="head text-[1.05rem]">What the gender values mean</legend>
            <p className="hint mt-1">Workers recorded as another or no gender stay in the headcount, but the Directive&apos;s measures compare women and men only.</p>
            {genderValues.map(([value, count]) => (
              <label key={value} className="mt-3 grid grid-cols-[1fr_12rem] items-center gap-3">
                <span><strong>{value}</strong> <span className="text-muted">({plural(count, "row")})</span></span>
                <select className="input" value={genderOf(value)} onChange={(e) => setGenders((g) => ({ ...g, [value]: e.target.value as "F" }))}>
                  <option value="">Choose</option>
                  <option value="F">Woman</option>
                  <option value="M">Man</option>
                  <option value="X">Another or not recorded</option>
                </select>
              </label>
            ))}
          </fieldset>
        )}
        <div className="space-y-5">
          <label className="field">
            <span>How numbers are written</span>
            <span className="hint mb-1.5 block">{NUMBER_REASON[numbers.reason]}</span>
            <select className="input" value={numberFormat ?? ""} onChange={(e) => setNumberChoice((e.target.value || null) as NumberFormat | null)}>
              <option value="">Choose a format</option>
              <option value="dot">1,234.56 (dot for decimals)</option>
              <option value="comma">1.234,56 or 1 234,56 (comma for decimals)</option>
            </select>
          </label>
          {(has("startDate") || has("endDate")) && (
            <label className="field">
              <span>How dates are written</span>
              <select className="input" value={dateFormat ?? ""} onChange={(e) => setDateChoice((e.target.value || null) as DateFormat | null)}>
                <option value="">Choose a format</option>
                <option value="iso">2026-12-31</option>
                <option value="dmy">31.12.2026 or 31/12/2026</option>
                <option value="mdy">12/31/2026</option>
              </select>
            </label>
          )}
        </div>
        <fieldset className="space-y-5">
          <legend className="head mb-3 text-[1.05rem]">About this import</legend>
          <label className="field">
            <span>Name</span>
            <input className="input" value={options.label} maxLength={80} onChange={(e) => setOptions({ ...options, label: e.target.value })} />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="field">
              <span>Period starts</span>
              <input className="input" type="date" value={options.periodStart} onChange={(e) => setOptions({ ...options, periodStart: e.target.value })} />
            </label>
            <label className="field">
              <span>Period ends</span>
              <input className="input" type="date" value={options.periodEnd} onChange={(e) => setOptions({ ...options, periodEnd: e.target.value })} />
            </label>
          </div>
          <label className="field">
            <span>Currency</span>
            <input className="input max-w-32 uppercase" value={options.currency} maxLength={3} onChange={(e) => setOptions({ ...options, currency: e.target.value.toUpperCase() })} />
          </label>
        </fieldset>
        <div className="space-y-6">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1.5 size-5 shrink-0 accent-primary" checked={useCodes} onChange={(e) => setUseCodes(e.target.checked)} />
            <span>
              <strong>Replace worker IDs with codes</strong>
              <span className="hint block">Codes such as W-0001 are made in your browser. You download the key and keep it.</span>
            </span>
          </label>
          {has("category") && (
            <label className="field">
              <span>How were the categories decided?</span>
              <span className="hint mb-1.5 block">
                A category groups the same work, or work of equal value, on skills, effort, responsibility and working
                conditions. This note goes in your report.
              </span>
              <textarea className="input" value={options.categoryNote} maxLength={1000} onChange={(e) => setOptions({ ...options, categoryNote: e.target.value })} />
            </label>
          )}
        </div>
      </div>

      {todo.length > 0 && (
        <div className="note mt-10">
          <p className="font-semibold">Before you can check the file</p>
          <ul className="list-disc pl-5">{todo.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <div aria-live="assertive">{problem && <p className="note note-flag mt-6">{problem}</p>}</div>
      <button type="button" className="btn btn-main mt-6" disabled={todo.length > 0} onClick={check}>Check {plural(csv.rows.length, "row")}</button>
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-t border-rule pt-2">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function IssueTable({ title, issues, fileName }: { title: string; issues: Issue[]; fileName: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? issues : issues.slice(0, 10);
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3>{title} ({issues.length})</h3>
        <button
          type="button"
          className="link-btn"
          onClick={() => download(fileName, toCsv([["row", "column", "problem", "how to fix it"], ...issues.map((i) => [i.line, i.column, i.problem, i.fix])]))}
        >
          Download this list
        </button>
      </div>
      <div className="scroll-x mt-3">
        <table className="ledger">
          <thead><tr><th>Row</th><th>Column</th><th>Problem</th><th>How to fix it</th></tr></thead>
          <tbody>
            {shown.map((i, n) => (
              <tr key={n}><td>{i.line ?? "All"}</td><td className="whitespace-nowrap">{i.column}</td><td>{i.problem}</td><td>{i.fix}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {issues.length > shown.length && <button type="button" className="link-btn mt-3" onClick={() => setAll(true)}>Show all {issues.length}</button>}
    </section>
  );
}
