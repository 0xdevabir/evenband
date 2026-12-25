# EvenBand: build plan

Read `PRD.md` first. Section numbers below (2.5, S7, P4) refer to it. Dev port **3101**. Repo and folder: `evenband`.

## 1. Stack

Default stack, no changes: Next.js App Router, TypeScript strict, Tailwind, SQLite with Drizzle (`better-sqlite3`), Vitest, pnpm. Plus `zod`, `papaparse` (browser only), `@fontsource-variable/archivo`, `@fontsource-variable/source-sans-3`, and Playwright for one end-to-end test. Charts are hand-written SVG, no chart library. PDF is the browser's print dialog, no headless browser.

Versions on npm on 2026-12-25: next 16.5.3, react 19.3.1, tailwindcss 4.3.5, drizzle-orm 0.45.4, drizzle-kit 0.31.11, better-sqlite3 13.2.0, zod 4.6.7, papaparse 5.7.2, vitest 5.1.2, typescript 7.1.2, eslint 10.17.0. Local tools: Node 24.14.1, pnpm 11.1.2.

Setup traps:
- pnpm 11 stops the install when a package's build script has not been ruled on. Add an `allowBuilds:` map to `pnpm-workspace.yaml` (`better-sqlite3: true`, and rule on any other package it names). `onlyBuiltDependencies` no longer exists. Prove it with a clean clone.
- TypeScript 7 and ESLint 10 are recent majors. If the Next.js lint setup does not support them, pin the previous major and note it in the README.
- Use fontsource, not `next/font/google`: the build must work without contacting Google.
- Add `better-sqlite3` to `serverExternalPackages`.
- Next.js server actions limit request bodies to about 1 MB by default. Send imports through a route handler with its own 6 MB limit.

`pnpm install && pnpm dev` must work with no `.env`: create `./data/evenband.db` (folder mode 0700, file 0600) and run committed migrations on first use. Env vars, all optional: `DATABASE_PATH`, `APP_ORIGIN`, `DEMO_ENABLED` (default true), `ALLOW_SIGNUP` (default true). Tests use a temporary database, never `./data`.

## 2. Structure

```
src/engine/        pure functions, no imports from db, next or react
  types.ts money.ts hours.ts stats.ts quartiles.ts measures.ts flags.ts
  scoring.ts breakdown.ts simulate.ts scope.ts dates.ts privacy.ts
src/import/        browser-safe: sniff.ts numbers.ts mapping.ts validate.ts codes.ts
src/rules/         directive.ts (constants + article refs), countries.ts (notes + sources), settings.ts (zod + defaults)
src/db/            schema.ts client.ts migrations/
src/server/        auth.ts guard.ts audit.ts retention.ts, one file per area for queries
src/app/           routes
src/components/    band-strip, quartile-bars, measure-panel, forms, table
scripts/           make-sample.ts reset-password.ts
public/sample/     evenband-sample-2026.csv
tests/             unit, server, e2e
```

`validate.ts` is the single source of import rules: the browser runs it for quick feedback and the server runs it again as the authority.

**Engine rules**
- Input: `Worker { id, sex: 'F'|'M'|'X', categoryKey|null, baseCents, varCents, hoursHundredths, ... }` and `Settings`.
- `ticks = roundHalfUp(cents x 10000 / hoursHundredths)`. Check: 4,000,000 cents / 200,000 hundredths -> 200,000 ticks = 20.0000 per hour. Use BigInt inside so nothing overflows.
- Compute base, var and total ticks each from cents. Do not add rounded base and var to get total.
- Averages are kept as `{ sum: bigint, n: number }`. Thresholds compare by cross-multiplication (PRD 2.6). Convert to a decimal only for display.
- Every measure returns `{ ok: true, value, men, women, nMen, nWomen } | { ok: false, reason, nMen, nWomen }`.

## 3. Data model

IDs are random (`crypto.randomUUID`). Times are ISO UTC; calendar dates are `YYYY-MM-DD` strings with no time zone conversion. Foreign keys on, cascade deletes, `secure_delete=ON`, WAL.

| Table | Columns |
|---|---|
| `users` | id, email (unique, lower case), password_hash (scrypt, own salt), is_demo, expires_at, created_at |
| `sessions` | id = SHA-256 of the token, user_id, expires_at |
| `login_attempts` | email_hash, at |
| `companies` | id, user_id, name, country, headcount, settings (JSON, zod), created_at |
| `datasets` | id, company_id, label, currency, period_start, period_end, is_sample, rows_total, delete_rows_after, rows_deleted_at, created_at |
| `workers` | id, dataset_id, code, sex, job_id, category_override, base_cents, var_cents, weekly_hours_h, hours_h, unpaid_h, overtime_h, start_date, end_date, location, performance. Unique (dataset_id, code) |
| `jobs` | id, dataset_id, title, skills, effort, responsibility, conditions (1-5 or null), override_band, override_reason. Unique (dataset_id, title) |
| `flag_reviews` | id, dataset_id, category_key, factors (JSON), reason, reps_view, reps_date, ready_at, remedy_note, remedy_due, remedied_at |
| `scenarios` | id, dataset_id, category_key, name, params (JSON), result (JSON), created_at |
| `snapshots` | id, company_id, dataset_id (null when the dataset is deleted), title, payload (JSON, aggregates only), confirmed_by, confirmed_at, submitted_on, created_at |
| `info_requests` | id, company_id, dataset_id, worker_id (null after row deletion), received_on, due_on, channel, answered_on |
| `audit_events` | id, company_id, user_id, kind, detail (no pay data, no worker codes), at |

If the CSV has a `category` column, `datasets` records `category_source = 'file'` (else `'scored'`) and `workers.category_override` holds the value. `hours_h` holds the final `H`; keep the inputs so a settings change can recompute it.

Snapshots must never contain a worker code or one person's pay. A category average where only one person of a sex is present **is** one person's pay: store the gap and counts and leave out **both** averages, because the gap plus one average reveals the other. A test covers this.

## 4. Routes

Public: `/` landing, `/check` scope check, `/method` formulas and sources, `/security`, `/signin`, `/signup`.

Signed in, all under `/c/[companyId]`:

| Route | Screen |
|---|---|
| `/companies` | list, create |
| `/c/[id]` | dashboard: next step, deadline, deletion date, open requests |
| `/c/[id]/import` | file -> map -> check -> confirm |
| `/c/[id]/d/[ds]/jobs` | job scoring |
| `/c/[id]/d/[ds]/measures` | seven measures |
| `/c/[id]/d/[ds]/flags` | flag board |
| `/c/[id]/d/[ds]/flags/[key]` | one category: people, reasons, simulator |
| `/c/[id]/d/[ds]/report` | build, checklist, export |
| `/c/[id]/reports/[snap]` and `/worker` | print pages |
| `/c/[id]/requests`, `/requests/[r]/letter`, `/requests/notice` | requests |
| `/c/[id]/settings` | rules, retention, delete, log |

Route handlers: `POST /api/c/[id]/import`, `GET /api/c/[id]/reports/[snap]/measures.csv`, `POST /api/demo`, `GET /api/health` (returns `{ok:true}` only). Other writes are server actions.

Every action and handler: get session -> load the record **through** the user's company -> 404 if missing -> zod parse -> write -> audit. Route handlers that change data also check `Origin`. Never use a client-sent company, dataset or worker ID without this check.

Security headers: CSP with `default-src 'self'` (use a nonce for Next's inline scripts, no `unsafe-eval` in production), `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `nosniff`. Session cookie: httpOnly, SameSite=Lax, Secure when the origin is https, 14 days.

## 5. Design direction

The name is the idea: an even band. Around the men's average in each category there is a band of plus or minus 5%. If the women's average sits inside it, the category is even. If it falls outside, it is flagged. This picture is the product's signature and appears on the landing page, flag board, simulator and report.

**Band strip** (one per category, one shared hourly pay axis):
- One horizontal pay line. Each woman is a filled circle above it, each man a hollow square below it, stacked when equal.
- Green band = men's average +/-5%. Tall tick = men's average. Diamond = women's average. A bracket joins the two and carries the gap, for example "6.82% less".
- In the simulator, the band and diamond move as the floor line is dragged; raised people leave a faint mark at their old position.
- The band uses the company's threshold and direction settings. Landing exactly on the edge counts as outside. The edge is the exact threshold, so the picture and the flag can never disagree. Text summary and table alternative for screen readers.

**Colour**: paper `#F3F6F4`, surface `#FFFFFF`, ink `#16211E`, muted `#55645F`, primary `#1F5B43`, band `#CFE5D6`, women `#8A4700`, men `#1C5F78`, flag `#B3261E`. All text pairs were computed at 5.3:1 or better on paper and band. Red means "flagged" and nothing else. No pink and blue. No gradients.

**Type**: Archivo (600, slightly wide) for headings and big figures; Source Sans 3 for text. Tabular figures in every table and measure. Body 16 px, tables 14 px.

**Layout**: a working ledger, not a grid of cards. Left rail shows the five workflow steps with their state (Import, Group, Measures, Flags, Report). Content is full-width rows with thin rules. Measures are one ruled table with the formula panel opening in place. On phones the rail becomes a step bar at the top, and the band strip keeps its axis with fewer labels.

**Tone**: plain, exact, calm. "Women in Band 3 are paid 6.82% less per hour on average." Never "Great news", "violation" or "compliant". Buttons say what happens: "Import 180 workers", "Delete pay rows now".

**Landing page**: headline about the job done ("Turn a payroll file into your EU pay gap report"), a live band strip built from the sample data with a draggable floor, the five steps, the scope check, what happens to your data, method and sources. No prices, testimonials, logos or user counts.

## 6. Feature checklist

One feature = one commit and push, with its tests. Typecheck, lint and tests pass before each.

- [x] **F1 Base app.** Next.js, Tailwind tokens, fonts, layout, database with automatic migrations, Vitest, security headers, `/api/health`, README, `.env.example`, `pnpm-workspace.yaml`. *Done when:* a clean clone runs with `pnpm install && pnpm dev` on 3101 and `git status` stays clean.
- [x] **F2 Measures engine.** `money`, `hours`, `stats`, `quartiles`, `measures`, `settings`. *Done when:* every table in PRD 2.7 is a passing test, including both alternatives of each setting, single-sex, zero male reference, under 4 workers, `X` workers, shuffled rows, and the wrong-method guard.
- [x] **F3 Flags, dates, scope, scoring, privacy.** The other engine modules except `simulate` and `breakdown`. *Done when:* the boundary, date, job score and headcount (99, 100, 149, 150, 249, 250) tables pass, and `privacy` tests cover all three `smallGroupRule` values.
- [x] **F4 Accounts and companies.** Sign up, in, out, attempt limit, companies, ownership guard, reset script. *Done when:* tests show user B gets 404 for user A's company, and the limit works.
- [x] **F5 Import.** Browser parsing, delimiter and number detection, mapping, blocked personal columns, codes and key file, validation, error CSV, confirm, server recheck. *Done when:* S5 cases pass; a test proves the request body holds only mapped fields; 5,000 rows import in under 5 seconds locally.
- [x] **F6 Sample data and demo.** Generator, committed CSV, demo workspace, 24-hour expiry. *Done when:* the PRD section 5 properties test passes and an expired demo is purged.
- [x] **F7 Job grouping.** Scoring screen with level descriptions, weights, band preview, "near the line", overrides, file categories. *Done when:* changing a level updates bands and measure (g); no pay is shown here.
- [x] **F8 Measures screen.** Seven measures, formula panels with real numbers, quartile bars, not-calculable states, excluded workers. *Done when:* Fixture A imported through the interface shows the PRD numbers.
- [x] **F9 Flag board.** Band strips, table view, statuses, Watch notes, single-sex and small-group notices. *Done when:* picture, table and engine agree for 5%, 4.9995% and -5%.
- [x] **F10 Reasons and remedy.** `breakdown`, factors, reason, representatives' view, remedy date, six-month date, joint assessment checklist. *Done when:* each status in PRD 2.6 can be reached and is tested.
- [x] **F11 Fix simulator.** `simulate`, floor and individual modes, lowest-floor search, cost, company effect, saved scenarios. *Done when:* the S10 table passes and dragging the floor stays smooth with 500 people.
- [x] **F12 Report and export.** Snapshots, Full and Worker versions, checklist, A4 print styles, CSV with escaping, submission date. *Done when:* snapshots do not change after later edits, contain no worker codes, and the Worker version has no averages or headcounts.
- [x] **F13 Information requests.** Log, due dates, letter, yearly notice, small-group handling. *Done when:* letters for all three rules match PRD 2.10 and overdue states are right.
- [x] **F14 Settings, retention and deletion.** Rule settings with labels, country notes, loose-value warnings, retention purge, deletes, log, `/security`. *Done when:* tests show rows gone after each delete and after expiry, and snapshots survive a rows-only delete.
- [x] **F15 Landing, scope check, method page, finish.** `/`, `/check`, `/method`, mobile and keyboard pass, Playwright run from demo to printed report, final README. *Done when:* the end-to-end test passes against a production build on 3101.

If time runs short, cut in this order: scenario comparison, individual raise mode, error-list CSV, the yearly notice. Do not cut engine tests, deletion, ownership checks or small-group handling.

## 7. Notes for the developer

1. **Average the hourly rates.** Mean of each person's hourly pay, not total pay over total hours. This is the easiest serious mistake.
2. **At least 5%, on unrounded values.** Integer comparison only. "5.00%" on screen must never sit next to "not flagged".
3. **Divide by the men's figure**, also when women earn more.
4. **"Remedied" and "Reason recorded" are the user's records**, not findings by the app.
5. **Settings change results.** Recompute on read. Only snapshots are frozen, and they store the settings used.
6. **Retention runs without cron**: once at startup and at most hourly on signed-in requests. Also check `delete_rows_after` when loading a dataset, so expired rows are never shown.
7. **Exports carry the not-legal-advice sentence and, for demos, "Sample data".** CSV exports carry both as a final row.
8. **Keep law in `src/rules/`** with article and source next to each value. No thresholds typed into components.
9. **README** covers: what it is, the not-legal-advice sentence, setup, env vars, password reset, backup and disk encryption advice, tests, formula summary, known unconfirmed rules (PRD 2.14).

## 8. Changes from plan

Made while building. Newest last.

- **Men's colour** is `#0B5E8A`, not `#1C5F78`. The planned value failed the chart palette check for chroma (it reads as grey). The new one passes it.
- **`workers.hours_h` is not stored.** The table keeps the inputs (`weekly_hours_h`, `hours_given_h`, `unpaid_h`, `overtime_h`) and works out `H` on every read, so a settings change can never leave an old value behind.
- **TypeScript 6 and ESLint 9.** `eslint-config-next` 16.5.3 requires TypeScript below 6.1, and `eslint-plugin-react` does not support ESLint 10.
- **Referrer policy is `same-origin`, not `no-referrer`.** With `no-referrer` a browser sends `Origin: null` on a normal form post, and the origin check then refuses the "Open the sample company" button. Other sites still receive nothing.
- F9: the pay axis on the band strips is logarithmic, not linear. On a linear axis the 5% band of a low-paid category is only a few pixels wide and that of a high-paid one is four times as wide. On a logarithmic axis equal distances are equal percentages, so the band has one width everywhere. The page says so under the legend.
- F11: saved scenarios store the plan only, not its result. The result is worked out again on every read, so it always follows the current rules and groups. The `result` column was dropped.
- F12: when a category has exactly one woman or one man, the saved report leaves out that category's averages and the company averages, and keeps the gap percentages. Otherwise one person's pay could be read or worked back from the report. The report also refuses to save while a reason or remedy contains a worker code.
- F12: the worker version uses the small-group rule stored in the saved report, so choosing the rule later needs a new report. A saved report never changes.
- F12: the report shows the band picture as a scale of percentages, with no pay points, because a saved report holds no single person's pay.
- F13: a file that covers less than a year gives "Gross pay in the reference period" in the letter, not "annual pay". The page tells the user that Article 7 speaks of annual pay.
- F13: a due date is worked out once, when the request is logged. Changing the reply time later applies to new requests only.
- **F14: `/account` was added** for deleting the account, and because the plan had no route for it.
- **F14: deleting only the pay rows keeps the information request log.** The requests lose their link to the worker and keep their dates, so there is still proof that a request was answered. Deleting the whole file deletes them.
- **F14: a threshold, remedy time or reply time that differs from the Directive is no longer labelled "Directive value"** on screen, in the report or in the CSV. It says "Looser" or "Stricter than the Directive".
- **F14: a shorter storage time is refused when it would delete rows at once.** The person deletes those rows first, on purpose.
- **F15: the landing page strip shows people of the sample company**, worked out by the same engine as the app, so its figures cannot drift from the product.
- **F15: the browser tests cover a second journey**, an account that imports Fixture A from PRD 2.7 as a CSV file and reads the expected gaps on the measures page. They fail on any console error.
- **Worked examples:** no test disagreed with the PRD, so no expected value was changed.
