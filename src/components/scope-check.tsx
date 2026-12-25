"use client";

import { useState } from "react";
import { COUNTRIES } from "@/rules/countries";
import { CountryNoteBlock, ReportingLine } from "./scope-notes";

/** Answers in the page. Nothing is sent, stored or put in the address. */
export function ScopeCheck() {
  const [workers, setWorkers] = useState("");
  const [country, setCountry] = useState("");
  const text = workers.trim();
  const headcount = /^\d{1,7}$/.test(text) && Number(text) > 0 ? Number(text) : null;
  const wrong = text !== "" && headcount === null;

  return (
    <div className="grid gap-x-12 gap-y-6 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <div className="space-y-5">
        <label className="block">
          <span className="label">Number of workers</span>
          <span className="hint mb-1.5 block" id="scope-count">Count them the way your national law says.</span>
          <input className="input num" inputMode="numeric" autoComplete="off" value={workers} onChange={(e) => setWorkers(e.target.value)} aria-invalid={wrong} aria-describedby="scope-count scope-wrong" />
          <span id="scope-wrong" className="mt-1 block text-flag">{wrong && "Enter a whole number, such as 180."}</span>
        </label>
        <label className="block">
          <span className="label">Country</span>
          <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">Choose a country</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="measure space-y-5" aria-live="polite">
        <div className="text-lg">
          {headcount === null ? <p className="text-muted">Enter the number of workers to see the date in the Directive.</p> : <ReportingLine headcount={headcount} />}
        </div>
        {country ? <CountryNoteBlock country={country} /> : <p className="text-muted">Choose a country to see what we found about its national law.</p>}
      </div>
    </div>
  );
}
