# EvenBand

EvenBand turns one payroll CSV into a draft EU gender pay gap report. It shows which groups of equal work have a gap of 5% or more, records the reasons, and prices the fix.

> EvenBand helps you prepare. It is not legal advice and does not decide whether you comply. National law may differ from the Directive: check your country's rules before you file or send anything.

It is written for employers of about 100 to 500 workers who fall under Directive (EU) 2023/970, without a pay consultant. You run it yourself.

1. **Import.** Match the columns of a payroll export. Your browser reads the file and sends only the columns you match.
2. **Group.** Score each job on skills, effort, responsibility and working conditions, to group jobs of equal value.
3. **Measures.** See the seven figures of Article 9(1), each with its working.
4. **Flags.** See which groups reach 5%, compare factors, record a reason, or try a pay floor or raises and see the cost.
5. **Report.** Save a version that no longer changes, then print it or save it as PDF or CSV. There is a separate version for workers.

It also logs workers' requests for pay information, with due dates and draft letters.

## Run it

Needs Node 22.18 or newer (built with 24) and pnpm 11. No `.env` file is needed.

```sh
pnpm install
pnpm dev        # http://localhost:3101
```

Choose "Open the sample company" on the first page to look around without an account. It opens a private copy with 180 fictional workers, deleted after 24 hours.

The first request creates `./data/evenband.db` and applies the migrations. For production:

```sh
pnpm build
pnpm start      # http://localhost:3101
```

Put it behind a proxy that serves https, and set `APP_ORIGIN`. Set `ALLOW_SIGNUP=false` once your own accounts exist.

## Environment

All optional. See `.env.example`.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_PATH` | `./data/evenband.db` | Where the SQLite file lives |
| `APP_ORIGIN` | the request's host | Public address, for example `https://pay.example.eu`. Used for the origin check and secure cookies |
| `DEMO_ENABLED` | `true` | `false` removes the sample company |
| `ALLOW_SIGNUP` | `true` | `false` stops new sign-ups |

## Look after the data

**EvenBand does not encrypt the database file.** Anyone who can read the file can read the pay in it.

- Turn on disk encryption on the machine that runs EvenBand, and limit who can sign in to it.
- To back up while it runs: `sqlite3 data/evenband.db ".backup 'evenband-backup.db'"`. Copying only the `.db` file can miss recent changes, which sit in the `-wal` file next to it.
- Encrypt backups, and delete them when the pay rows in them are due for deletion. EvenBand cannot reach them.
- Pay rows are deleted 365 days after import, or after the time you set per company. Reports you saved stay.
- The key that links worker codes to people is downloaded to your computer when you import. EvenBand has no copy, so keep it safe.

The app's own page on this is `/security`.

### Set a new password for someone

EvenBand sends no email. On the computer that runs it:

```sh
pnpm reset-password person@example.eu
```

It asks for the new password and signs that person out everywhere. If you use `DATABASE_PATH`, set it for this command too.

## How the figures are worked out

- **Hourly pay** = (basic pay + variable pay) / paid hours, for each person first. Averages are the mean of those hourly rates. They are not total pay over total hours, which would count full-time workers more.
- **Gap** = (men's figure - women's figure) / men's figure x 100. A minus sign means women are paid more.
- **Quarters**: everyone sorted by hourly pay and cut into four groups of equal size.
- **Job score** = the sum of weight x level (1 to 5) over the four criteria, from 100 to 500. A new band starts every 50 points.
- **Flag**: a gap of at least 5% in a category. Exactly 5% counts. The test compares whole numbers without rounding, so 4.9995% is shown as "just under 5%" and is not flagged.
- If a group has only women or only men, EvenBand says that the gap cannot be calculated.

`/method` in the app explains each one with its article. The full rules are in [docs/PRD.md](docs/PRD.md), section 2, and in code in [src/rules](src/rules) and [src/engine](src/engine).

## What is not confirmed

Read this before you rely on a figure.

- **The Commission FAQ of 6 August 2026 was not read directly.** Its [PDF](https://commission.europa.eu/document/download/828ecf2a-e13d-4346-bdca-7eccbbfe28d3_en?filename=FAQs%20on%20the%20pay%20transparency%20Directive%20%28EU%29_2023_970.pdf) could not be opened as text, only summaries by law firms. They do not mention hours, equal pay on a quarter line, people with no bonus, or the direction of the 5% test.
- **National rules come from law and advisory firms, not from the laws themselves**, as found on 25 December 2026. They are shown as notes for 14 countries and never change a setting.

The Directive does not settle the points below. Each is a setting per company with the default shown, is labelled as not confirmed in the app, and is printed on every report.

| Setting | Default |
|---|---|
| Pay tested against the 5% flag | Total pay. The other option also tests basic and variable pay alone |
| Direction of the flag | Either way: women or men paid less |
| Headline figure for (a) to (d) | Hourly pay. The other option is pay in the period |
| Hours used for hourly pay | Contracted hours less unpaid absence. The other option adds overtime |
| Who counts in variable pay | Everyone, with 0 for people who got none. The other option counts only people who got some |
| Equal pay on a quarter line | Split across the line in proportion. The other option orders by worker code |
| Smallest group shown, for each sex | 5 people |
| Job scoring weights | 25 each for skills, effort, responsibility and working conditions |
| Band width | 50 points |

These depend on national law:

| Setting | Default |
|---|---|
| Rule for small groups in replies to workers | Not chosen. EvenBand asks before it writes a letter that could show one person's pay |
| Reference period | The calendar year 2026 |
| Reporting dates | The dates in Article 9, by number of workers |

EvenBand does not collect data on pay after parental leave, which a joint pay assessment needs (Article 10(2)).

## Tests

```sh
pnpm check      # types, lint, and unit and server tests

pnpm exec playwright install chromium      # once
pnpm build && pnpm test:e2e                # browser tests, needs port 3101 free
```

Every worked example in the PRD is a test. The browser tests use the production build and a throwaway database.

## Good to know

- **Built with** Next.js, React, SQLite with Drizzle, and Tailwind CSS.
- **Sample data** is made up. `pnpm sample` makes `public/sample/evenband-sample-2026.csv` again.
- **Pinned versions.** TypeScript stays on 6 and ESLint on 9. `eslint-config-next` 16.5 does not accept TypeScript 7, and a plugin it uses does not run on ESLint 10.
- **Plan and progress** are in [docs/PLAN.md](docs/PLAN.md), with the changes made while building.
