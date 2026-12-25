# EvenBand: product requirements

Written 2026-12-25. Build order, data model and routes are in `PLAN.md`.

## 1. Product

EvenBand turns one payroll CSV into a draft EU gender pay gap report. It shows which groups of equal work have a gap of 5% or more, records the reasons, and prices the fix.

It supports preparation only. This sentence must appear in the site footer, on every report and letter, and in the README:

> EvenBand helps you prepare. It is not legal advice and does not decide whether you comply. National law may differ from the Directive: check your country's rules before you file or send anything.

**Users**
- Primary: HR or reward manager at a 100-500 person company in the EU, with no compensation team. Has a payroll export and a spreadsheet.
- Secondary: payroll bureau or HR consultant running this for several companies.
- Workers and workers' representatives receive outputs (letters, the worker version of the report). They have no accounts.

**Core workflow**

Import payroll CSV -> group jobs into categories of equal work -> see the seven measures and flagged categories -> justify or simulate a fix for each flag -> export the report.

## 2. Rules

### 2.1 How to read the labels

- **CONFIRMED**: read in the official text, [Directive (EU) 2023/970](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:32023L0970) (EUR-Lex, read 2026-12-25).
- **UNCONFIRMED**: the Directive does not settle it. We chose a default and made it a setting (section 2.12). The interface and report must say it is a chosen method, not a legal rule.
- **NATIONAL**: the Directive leaves it to the Member State.

A Directive binds Member States; employers follow the national law that carries it out. Never write "the law requires you to" based on the Directive alone. Write "the Directive says".

### 2.2 Who reports, and when (Article 9(2)-(5))

CONFIRMED:

| Workers | First report by | Then | Covers |
|---|---|---|---|
| 250 or more | 7 June 2027 | every year | previous calendar year |
| 150 to 249 | 7 June 2027 | every 3 years | previous calendar year |
| 100 to 149 | 7 June 2031 | every 3 years | previous calendar year |
| under 100 | no duty under the Directive | voluntary | national law may require it, Art. 9(5) |

NATIONAL: lower thresholds, later first dates, how headcount is counted, the filing route. The user types the headcount. Never derive it from the number of imported rows.

### 2.3 Definitions (Article 3(1))

CONFIRMED:
- **Pay** (a): basic wage or salary plus any other consideration, in cash or in kind, received directly or indirectly ("complementary or variable components"). Recital 21 lists examples: bonuses, overtime compensation, travel facilities, housing and food allowances, compensation for attending training, payments in the case of dismissal, statutory sick pay, statutory required compensation, occupational pensions.
- **Pay level** (b): gross annual pay and the corresponding gross hourly pay. Recital 22: it can be based on the actual pay specified for the worker, however it is set.
- **Gender pay gap** (c): difference in average pay levels between female and male workers, as a percentage of the average pay level of **male** workers.
- **Median pay level** (d), **median gender pay gap** (e): the same with medians, as a percentage of the **male** median.
- **Quartile pay band** (f): each of four equal groups of workers divided by pay level, lowest to highest.
- **Category of workers** (h): workers doing the same work or work of equal value, grouped in a non-arbitrary way on the Article 4(4) criteria, by the employer and, where applicable, together with workers' representatives.

### 2.4 Hourly pay per worker

For worker *i* in the reference period:

```
H     = paid hours in the period
base  = gross ordinary basic pay in the period
var   = gross complementary or variable pay in the period
hourlyBase  = base / H
hourlyVar   = var / H
hourlyTotal = (base + var) / H
annual      = base + var
```

**Hours (UNCONFIRMED).** The Directive gives no hours formula. Default `contractual`:
- If the file has `hours_in_period`, use it.
- Otherwise `H = weekly_hours x (calendar days employed in the period, both ends included) / 7`.
- In both cases subtract `unpaid_absence_hours` if supplied, so unpaid leave does not look like low pay.
- If absence leaves `H` at zero or less, leave the worker out of every pay measure with the reason `no_paid_hours`. List them for the user and count them in the method section. This is not an import error.
- Alternative setting `contractual_plus_overtime` adds `overtime_hours`. Use the same `H` for base, variable and total so they add up.

Support for the default: Germany's expert commission treats contractual hours as acceptable ([Norton Rose Fulbright summary](https://www.nortonrosefulbright.com/en-fr/insights/publications/2026/02/eu-pay-transparency-creating-clarity-on-pay-and-comparison-methodologies)). That is advice about Germany, not an EU rule.

**Part-time workers.** They count as one worker each, never weighted by hours. Their actual pay is divided by their actual hours. Do not scale pay to full time and do not divide total pay by total hours (section 2.7 shows how that gives a wrong answer).

**Which pay level is the headline (UNCONFIRMED).** The Directive names both annual and hourly. Default headline: hourly. Always print the annual gap next to it as a secondary figure, labelled "actual pay in the period, not adjusted for hours".

**What goes in variable pay (NATIONAL, partly UNCONFIRMED).** The user maps one or more columns to "variable" and the app sums them. Show a help panel with the Recital 21 list plus these notes, marked as secondary sources:
- Commission FAQ of 6 August 2026, as reported by [Ogletree](https://ogletree.com/insights-resources/blog-posts/european-commission-pay-transparency-directive-faqs-leave-some-issues-unaddressed/) and [L&E Global](https://leglobal.law/2026/09/25/european-commission-clarifies-the-pay-transparency-directive-in-a-faq/): benefits given to all workers on identical terms (laptops, meal vouchers) can be left out.
- Severance: named as pay in Recital 21, but the German commission would exclude it from reporting. The user decides and notes it.
- Benefits in kind need a money value. The Directive gives no valuation method.

**Rounding.** Money is stored in integer cents. Each worker's hourly figure is stored as an integer in 1/10,000 of the currency unit ("ticks"), rounded half up. Hours are stored in integer hundredths. After that, no rounding until display. Compare against thresholds with exact integers (BigInt), never with a rounded percentage or a float.

### 2.5 The seven measures (Article 9(1)(a)-(g))

CONFIRMED: the list. `M` = male workers, `F` = female workers, `avg` = plain mean of individual hourly figures.

| Art. 9(1) | Measure | Formula |
|---|---|---|
| (a) | Gender pay gap | `(avg(M.hourlyTotal) - avg(F.hourlyTotal)) / avg(M.hourlyTotal) x 100` |
| (b) | Gap in complementary or variable components | same, with `hourlyVar` |
| (c) | Median gender pay gap | `(median(M.hourlyTotal) - median(F.hourlyTotal)) / median(M.hourlyTotal) x 100` |
| (d) | Median gap in complementary or variable components | same, with `hourlyVar` |
| (e) | Proportion receiving variable components | women: `count(F with var > 0) / count(F)`; men likewise |
| (f) | Proportion of women and men in each quartile band | see below |
| (g) | Gap by category, split into basic and variable | formula (a) inside each category, once with `hourlyBase` and once with `hourlyVar` |

- **Sign.** Positive: women are paid less. Negative: women are paid more. Always say it in words too.
- **Median.** Sort; the middle value for an odd count, the mean of the two middle values for an even count. Equal values need no special handling.
- **Not calculable.** If a sex has no workers, or the male mean or median is 0, return a reason code (`no_men`, `no_women`, `male_reference_zero`), show "Not calculable" with the reason, and never show 0%, NaN or Infinity.
- **Who counts in (b) and (d) (UNCONFIRMED).** Default `all`: everyone, with 0 for people who got none, because Article 3(1)(c) averages over the employer's workers. Alternative `recipients`: only people with variable pay, the approach in the [UK guidance](https://www.gov.uk/guidance/making-your-gender-pay-gap-calculations). Print both in the report's method section; the setting picks the headline.

**Quartile bands (f).** CONFIRMED: four equal groups by pay level. UNCONFIRMED: uneven totals and ties. Defaults follow the UK published method, as a reasonable precedent only:
1. Sort by `hourlyTotal`, lowest first. Q1 is lowest.
2. `q = floor(n / 4)`, `r = n mod 4`. Extra places: `r=1` -> Q1; `r=2` -> Q1 and Q3; `r=3` -> Q1, Q2 and Q3.
3. **Ties across a boundary, default `proportional`:** when people on identical hourly pay straddle a boundary, split the women and the men of that tied group across the bands in proportion to the places each band takes. Counts may be fractions. Result does not depend on row order.
4. Alternative `worker_id`: break ties by worker ID ascending (plain string compare). Whole people, but arbitrary.
5. Display share of women and men **within each band** (they total 100%). Also put "share of all women / all men who are in this band" in the CSV.
6. With fewer than 4 workers, return `too_few_workers`.

**People recorded with another or no gender (NATIONAL, UNCONFIRMED).** The measures are defined for female and male workers; Recital 6 leaves third-gender recognition to national rules. Accept `X`. Keep these workers in the total count and leave them out of all female/male calculations and the quartile ranking. State this in the method section. Show how many only if the count is at least the small-group minimum; otherwise say "a small number".

### 2.6 The 5% flag and joint pay assessment (Article 10)

CONFIRMED. A joint pay assessment is needed when **all three** hold (Art. 10(1)), for employers subject to reporting:
- (a) the report shows a difference in average pay level of **at least 5%** in any category;
- (b) the employer has not justified it on objective, gender-neutral criteria;
- (c) the employer has not remedied it within **six months of the date the report was submitted**.

So exactly 5% counts. (Article 24(2), on public contracts, says "more than 5%". Do not mix them.)

```
flagged when |sumM x nF - sumF x nM| x 10000 >= thresholdBps x (sumM x nF)
```
using integer sums of `hourlyTotal` ticks, with `thresholdBps = 500`.

UNCONFIRMED, so settings:
- **Which pay is tested.** Default `total`, because Article 10 speaks of "average pay level" and Article 3 defines that from all pay. Alternative `any`: total, basic or variable. In default mode, show an unflagged "Watch" note when basic or variable alone reaches 5%.
- **Direction.** Default `either`: the text says "a difference". Alternative `women_lower`.

Status per flagged category, derived from data and never typed:

| Status | Condition |
|---|---|
| Needs review | flagged, no reason or remedy recorded |
| Reason recorded | a justification is marked ready |
| Remedy planned | a remedy is recorded with a target date |
| Remedied | a later dataset or an entered completion note, with date |
| Joint assessment likely | submitted date + 6 months has passed, not justified, not remedied |

Say "Reason recorded", never "Justified" or "Compliant". Recital 43 says an assessment is also due where workers' representatives do not agree with the reason, so record their view: `not consulted`, `agreed`, `did not agree`. `did not agree` shows a warning and stops the status counting as settled.

A joint pay assessment (Art. 10(2)) also needs data on pay improvements after parental and similar leave, which EvenBand does not collect. The flag page must say so and list the seven points (a) to (g) as a checklist.

### 2.7 Worked examples (use as tests)

**Fixture A.** 10 workers, reference period 2026, hours given directly, EUR.

| ID | Sex | Category | Hours | Basic | Variable | Hourly basic | Hourly var. | Hourly total |
|---|---|---|---|---|---|---|---|---|
| M1 | M | C3 | 2000 | 40,000 | 4,000 | 20.00 | 2.00 | 22.00 |
| M2 | M | C3 | 2000 | 44,000 | 0 | 22.00 | 0 | 22.00 |
| M3 | M | C3 | 1000 | 21,000 | 1,000 | 21.00 | 1.00 | 22.00 |
| W1 | F | C3 | 2000 | 38,000 | 2,000 | 19.00 | 1.00 | 20.00 |
| W2 | F | C3 | 1000 | 20,000 | 0 | 20.00 | 0 | 20.00 |
| W3 | F | C3 | 2000 | 42,000 | 1,000 | 21.00 | 0.50 | 21.50 |
| M4 | M | C5 | 2000 | 60,000 | 6,000 | 30.00 | 3.00 | 33.00 |
| M5 | M | C5 | 2000 | 64,000 | 0 | 32.00 | 0 | 32.00 |
| W4 | F | C5 | 2000 | 62,000 | 3,000 | 31.00 | 1.50 | 32.50 |
| W5 | F | C5 | 1000 | 30,000 | 500 | 30.00 | 0.50 | 30.50 |

| Measure | Men | Women | Expected |
|---|---|---|---|
| (a) mean gap, hourly | 26.20 | 24.90 | **4.9618%** |
| (c) median gap, hourly | 22.00 | 21.50 | **2.2727%** |
| (b) variable mean, `all` | 1.20 | 0.70 | **41.6667%** |
| (b) variable mean, `recipients` | 2.00 | 0.875 | **56.2500%** |
| (d) variable median, `all` | 1.00 | 0.50 | **50.0000%** |
| (d) variable median, `recipients` | 2.00 | 0.75 | **62.5000%** |
| (e) receiving variable pay | 3 of 5 = 60% | 4 of 5 = 80% | |
| Annual mean gap (secondary) | 48,000 | 39,700 | 17.2917% |

The wrong method, total pay / total hours, gives 26.6667 against 24.8125 = 6.9531%. Add a test that the engine does **not** return this.

(f) Quartiles: `n=10`, sizes 3, 2, 3, 2.

| Band | Women | Men | Women share |
|---|---|---|---|
| Q1 | 3 | 0 | 100% |
| Q2 | 0 | 2 | 0% |
| Q3 | 1 | 2 | 33.33% |
| Q4 | 1 | 1 | 50% |

(g) Categories:

| Category | Basic gap | Variable gap (`all`) | Total gap | Flag (default) |
|---|---|---|---|---|
| C3 | 21 v 20 = 4.7619% | 1.00 v 0.50 = 50% | 22 v 20.50 = **6.8182%** | **Yes** |
| C5 | 31 v 30.50 = 1.6129% | 1.50 v 1.00 = 33.3333% | 32.50 v 31.50 = 3.0769% | No (Watch: variable) |

**Quartile tie.** Hourly: F 10, M 11, F 12, F 12, M 12, M 15, F 16, M 17. Three people on 12 fill two places in Q2 and one in Q3.

| Band | Women | Men | Women share |
|---|---|---|---|
| Q1 | 1 | 1 | 50% |
| Q2 | 1.3333 | 0.6667 | 66.67% |
| Q3 | 0.6667 | 1.3333 | 33.33% |
| Q4 | 1 | 1 | 50% |

Shuffling the input rows must not change this.

**Boundary cases.**

| Men avg | Women avg | Gap | Flag |
|---|---|---|---|
| 20.0000 | 19.0000 | exactly 5% | Yes |
| 20.0000 | 19.0001 | 4.9995% | No; display "just under 5%", not "5.00%" |
| 20.0000 | 21.0000 | -5% (women paid more) | Yes with `either`, no with `women_lower` |
| 0 | any | not calculable | `male_reference_zero` |

**Hours.** 40 h/week, all of 2026: `40 x 365/7 = 2085.71`. 20 h/week from 1 July to 31 December (184 days): `525.71`. 40 h/week from 1 August to 31 December (153 days): `874.29`.

### 2.8 Job scoring (Article 4(4), Recital 26)

CONFIRMED:
- The four criteria are **skills, effort, responsibility and working conditions**, plus other relevant factors if appropriate.
- They must be objective, gender-neutral and agreed with workers' representatives where such representatives exist. "Relevant soft skills shall not be undervalued."
- Recital 26: each of the four is weighed by its relevance to the job.

The Directive sets **no** points, weights or band widths. Those below are EvenBand's, UNCONFIRMED, and editable:
- Level 1 to 5 on each criterion, with a plain description for each level. Descriptions must name soft skills and emotional effort (caring for upset clients, coordinating people) next to technical skill and physical effort.
- Weights are whole percentages totalling 100, one set per company. Default 25 each. Changing them needs a written reason.
- `points = sum(weight x level)`, from 100 to 500.
- `band = min(8, floor((points - 100) / width) + 1)`, default width 50 points.
- A category is a band. A job can be moved by hand, with a reason (at least 20 characters).
- Jobs within 10 points of a band edge show "near the line".
- Score the job, not the person. The scoring screen shows no pay figures and no gender split.

| Weights | Levels | Points | Band |
|---|---|---|---|
| 30/20/30/20 | 4,3,3,2 | 310 | 5 |
| 25 each | 1,1,1,1 | 100 | 1 |
| 25 each | 5,5,5,5 | 500 | 8 |
| 25 each | 3,2,2,3 | 250 | 4 |
| 25 each | 2,3,2,3 | 250 | 4 (different job, same value, same category) |
| 25 each | 3,2,2,2 | 225 | 3 |

Alternative path: the file already has a `category` column, used as it is after the user confirms how it was decided. Link users to the [EIGE / Commission guidelines](https://eige.europa.eu/gender-mainstreaming/toolkits/gender-neutral-job-evaluation) for a full method. EvenBand is a first pass.

### 2.9 Worker information requests (Article 7)

CONFIRMED:
- Workers can ask for, and receive **in writing**, their own pay level and the average pay levels, broken down by sex, for their category (7(1)). They can ask through representatives or an equality body (7(2)).
- They can ask for clarification and get a substantiated reply (7(2)).
- Employers tell all workers about this right **every year** (7(3)).
- Reply in a reasonable time and **within two months of the request date** (7(4)).
- Employers may require that other people's pay information is used only to exercise the right to equal pay (7(6)). Do not suggest workers must keep their own pay secret (7(5)).
- The format must be accessible to people with disabilities (Art. 8).
- The idea file's Article 7 claims were right. No headcount limit appears in Article 7: it applies to small employers as well.

Date rule for "+N months": same day N months later, or the last day of that month if it does not exist. Test: requested 31 Dec 2026 -> 28 Feb 2027. Submitted 7 June 2027 + 6 months -> 7 Dec 2027. Submitted 31 Aug 2027 + 6 months -> 29 Feb 2028.

The letter gives the worker's gross annual and gross hourly pay, and the average gross annual and gross hourly pay for women and for men in the category.

### 2.10 Small groups (Article 12)

CONFIRMED: data given out under Articles 7, 9 and 10 falls under the GDPR, and may be used only for equal pay (12(1), 12(2)). **Member States may decide** that when information would reveal an identifiable worker's pay, only workers' representatives, the labour inspectorate or the equality body get it (12(3)).

This matters: restricting data is **not automatically allowed**. It depends on national law. So:
- Setting `smallGroupRule`: `unknown` (default), `restrict_allowed`, `no_restriction`.
- Setting `minGroupSize`, default 5 **per sex** per category. UNCONFIRMED: the Directive gives no number.
- Under `unknown`, small-group letters and the worker version of the report are blocked until the user picks a rule. Explain why in one sentence.
- Under `restrict_allowed`, replace the figures with "This group is small enough to identify someone. Please ask your workers' representatives, the labour inspectorate or the equality body." The worker's own pay is always included.
- Under `no_restriction`, show the figures with a warning to the HR user first.
- The worker version shows gap percentages by category and **no** averages, totals or per-category headcounts, so protected figures cannot be worked out by subtraction.
- Never merge small categories to hide them: category membership must follow the job criteria.

### 2.11 What else must happen

CONFIRMED, shown as a report checklist:
- Management confirms accuracy after consulting workers' representatives, who can see the methodology (9(6)).
- (a)-(g) go to the national authority. The employer may publish (a)-(f) (9(7)).
- (g) goes to all workers and their representatives. The previous four years go to the inspectorate and equality body on request, if available (9(9)).
- Questions get a substantiated reply. Unjustified differences are remedied within a reasonable time (9(10)).

### 2.12 Settings

Stored per company, validated on the server, printed in every report's method section.

| Setting | Default | Label |
|---|---|---|
| `headcount` | asked | NATIONAL counting |
| `country` | asked | |
| `periodStart`, `periodEnd` | 2026-01-01, 2026-12-31 | NATIONAL |
| `firstReportDate`, `frequencyYears` | from 2.2 | NATIONAL |
| `flagThresholdBps` | 500 | Directive value |
| `flagBasis` | `total` | UNCONFIRMED |
| `flagDirection` | `either` | UNCONFIRMED |
| `remedyMonths` | 6 | Directive value |
| `infoReply` | 2 months (months or days) | Directive maximum |
| `headlinePay` | `hourly` | UNCONFIRMED |
| `hoursBasis` | `contractual` | UNCONFIRMED |
| `variableBase` | `all` | UNCONFIRMED |
| `quartileTies` | `proportional` | UNCONFIRMED |
| `smallGroupRule` | `unknown` | NATIONAL |
| `minGroupSize` | 5 (allowed 2-20) | UNCONFIRMED |
| `criteriaWeights`, `bandWidth` | 25 each, 50 | UNCONFIRMED |
| `retentionDays` | 365 (30-1825) | product choice |

Warn, without blocking, when the user sets a value looser than the Directive (threshold above 500, reply over 2 months, remedy over 6 months).

### 2.13 National notes

Law was still moving in December 2026. Sources: [Eversheds Sutherland, Sept 2026](https://www.eversheds-sutherland.com/en/united-kingdom/insights/eu-pay-transparency-directive-snapshot-update-september-2026), [Forvis Mazars](https://www.forvismazars.com/pl/en/insights/blog/articles-opinions/pay-transparency-in-the-eu), [Forvis Mazars Slovakia](https://www.forvismazars.com/sk/en/insights/latest-news-and-press-releases/ministry-publishes-methodology-on-equal-pay). These are law and advisory firm summaries, **not checked against national statutes**.

Show these as dated notes ("checked 2026-12-25, secondary source") with the source link. **Never change a setting automatically from a note.** Countries not listed get "We have no checked note for this country."

| Country | State | Note |
|---|---|---|
| Slovakia | In force 7 June 2026 | First report by 7 June 2027 for 150+, covering **1 Aug to 31 Dec 2026**, so the period must be editable. Later reports reported as due 15 April. Average-pay requests reported as starting 2028 |
| Italy | In force 7 June 2026 | "Pay level" for reporting reported as narrower than the Directive; collective agreements are the main reference for categories |
| Lithuania | In force | Employers send data to Sodra, which calculates the figures |
| Malta | In force 7 June 2026 | One source gives an 8-day reply time; check |
| Greece | In force 6 July 2026 | Reporting reported to apply from 1 Nov 2026; check |
| Spain | Unclear | Sources conflict on whether it is fully enacted; draft uses 50+ workers |
| Czechia | Draft | First reports 2028 |
| Denmark | Draft | First reports 1 Sept 2028, prepared by Statistics Denmark |
| Netherlands | Draft | First reports 7 June 2028; will miss 1 Jan 2027 start |
| Poland | Partly enacted | Draft: 30-day reply |
| Romania | Draft | 30-day reply reported (one source says working days); 90 working days to remedy |
| France, Portugal | Draft | 50+ workers |
| Germany | No draft published | |

### 2.14 Could not confirm

- **Commission FAQ of 6 August 2026** ([PDF](https://commission.europa.eu/document/download/828ecf2a-e13d-4346-bdca-7eccbbfe28d3_en?filename=FAQs%20on%20the%20pay%20transparency%20Directive%20%28EU%29_2023_970.pdf)): we could not open the PDF text, only law firm summaries. Someone should read it before launch, looking for hours, ties, zero bonuses and 5% direction. The summaries mention none of these.
- National figures in 2.13.
- Every item marked UNCONFIRMED above.

## 3. Privacy requirements

Payroll data is sensitive. These are testable requirements.

- **P1 Less data in.** The CSV is parsed in the browser. Only mapped columns are sent. The original file is never uploaded or stored. The preview and the "you are sending" summary show this.
- **P2 No names.** Headers that look like name, email, phone, address, birth date, bank account, tax or national ID are marked "will not be sent" and cannot be mapped.
- **P3 Codes.** An option, on by default, replaces worker IDs with codes (W-0001) in the browser and downloads the key file for the user to keep. The server never receives the key.
- **P4 Deletion.** Delete a dataset, a company or the account, with typed confirmation. Worker rows, information requests that point to them and per-person simulation choices go too. Use `PRAGMA secure_delete=ON` and `wal_checkpoint(TRUNCATE)` after deletes. Say plainly that backups and exported files are the user's to delete.
- **P5 Retention.** Worker rows are deleted `retentionDays` after import. Report snapshots, which hold aggregates and no worker IDs, are kept until deleted, because Article 9(9) covers the previous four years. The dashboard shows the deletion date.
- **P6 Separation.** Every query filters by the signed-in user's company. Someone else's ID returns 404.
- **P7 Nothing leaks.** No analytics, no third-party requests, self-hosted fonts, no pay values or worker IDs in URLs, logs, error messages or page titles. Private pages send `Cache-Control: no-store`.
- **P8 Purpose.** The import screen states Article 12(2): use only for equal pay.
- **P9 Honest security page.** Say what is done, and that the database file is **not** encrypted by the app, so the host should use disk encryption. No certification claims.

## 4. User stories and acceptance criteria

**S1 Scope check (public).** As an HR manager I enter headcount and country and see when I may have to report.
- 250 -> yearly from 7 June 2027. 249 and 150 -> every 3 years from 7 June 2027. 149 and 100 -> every 3 years from 7 June 2031. 99 -> no duty under the Directive, national law may differ.
- Shows the country note, its date and source. Works without an account and stores nothing.

**S2 Account.** I sign up with email and password (12+ characters), sign in and sign out.
- Same error for unknown email and wrong password. 5 failed tries in 15 minutes for an email blocks it for 15 minutes.
- No email is sent by the app. The sign-in page says how the host resets a password (command in README).

**S3 Demo.** I open a sample company without signing up.
- One click creates a private temporary workspace with 180 fictional workers. "Sample data" is visible on every page and every export.
- It is deleted after 24 hours. Real imports are disabled there, with a link to sign up.

**S4 Companies.** I manage several companies, and keep their data apart.

**S5 Import.** I import a CSV of up to 5,000 rows and 5 MB.
- Accepts comma, semicolon or tab; UTF-8 with or without BOM; `1,234.56`, `1.234,56` and `1 234,56`. The user picks the number format, prefilled by detection. Ambiguous values are never guessed silently.
- Required: worker ID, gender, job title, basic pay, and either hours in the period or weekly hours. Optional: variable pay (one or more columns), category, start date, end date, unpaid absence hours, overtime hours, location, performance rating, currency.
- Gender values are mapped by the user (for example `K`, `Ž`, `Donna`), not guessed silently.
- **Blocks import:** duplicate worker IDs, missing or zero contracted hours (before absence is subtracted), missing or negative basic pay, unmapped gender value, more than one currency, end before start, hours above 8,784 for the period.
- **Warns:** hourly pay below 1/5 or above 5 times the median, weekly hours over 60, job title held by one person.
- Errors list row number, column and a fix. Download the error list as CSV. Nothing is saved until the user confirms.
- The server checks everything again.

**S6 Group jobs.** I score each job on four criteria and see bands form.
- Formula and examples as in 2.8. Unscored jobs are listed, and measure (g) waits for them. Company measures (a)-(f) do not wait.
- Overrides need a reason. A category with only women or only men says "No comparison possible in this group" and explains that Article 19 allows other evidence.

**S7 Measures.** I see all seven measures with formula, article and people counts.
- Fixture A values match to 4 decimals. Percentages display with 2 decimals.
- Each measure has a "How this is worked out" panel with the real numbers filled in.

**S8 Flag board.** I see every category on the band chart, flagged ones first.
- Exactly 5% is flagged; 4.9995% is not. Each category shows people counts, averages, gap in words, and status.
- Clicking a person's dot shows the code and pay figures. The same data is available as a table.

**S9 Reasons.** For a flagged category I record why.
- Pick one or more factors: performance, competence or skills, seniority, location, market scarcity, working conditions or shifts, collective agreement, protected past pay, other. Write a reason of at least 40 characters. Record the representatives' view and date.
- If the data has location, performance or start date, show the gap **within** each group (for example, by site), so the user sees whether the factor explains the gap. Label it "a check, not proof". Tenure groups: under 2 years, 2 to under 5, 5 and over, measured at period end.
- Notices: market scarcity "should be treated with caution" (Commission FAQ, as reported by Ogletree); a collective agreement is not automatically a good reason (as reported by L&E Global).
- Drafts save. Marking ready needs all required fields.

**S10 Fix simulator.** I test raises and see gap and yearly cost at once.
- Modes: raise everyone in the category below a basic hourly floor; raise chosen people by a percentage or to an amount.
- "Find the lowest floor" tries every cent from the lowest to the highest basic hourly pay and returns the first where the category is no longer flagged. If none works (variable pay can keep a gap open), say so.
- The floor applies to **both sexes**. A women-only or men-only raise is available only through choosing people, with this notice: "Raising pay by sex can itself be unlawful. Tie each raise to a job-related reason."
- Cost = `sum(raise per hour x yearly hours)`, where yearly hours = `weekly_hours x 365/7`, or `H` if weekly hours are missing (say which was used). Optional employer cost percentage, default 0, shown separately.
- Shows the new gap for the category and for the company. Save, name, compare and delete scenarios.
- Tests on Fixture A, category C3, cost using `H`:

| Floor | Men avg | Women avg | Gap | Cost |
|---|---|---|---|---|
| 20.00 | 22.0000 | 20.8333 | 5.3030%, still flagged | 2,000 |
| 20.19 | | | 5.0008%, still flagged | |
| **20.20** (lowest that works) | 22.0667 | 20.9667 | 4.9849% | 3,000 |
| 20.50 | 22.1667 | 21.1667 | 4.5113% | 4,500 |

Company gap after floor 20.50: 26.30 v 25.30 = 3.8023%. Women-only floor of 20.10 gives exactly 5% and is **still flagged**; 20.11 gives 4.9697%, cost 2,330.

**S11 Report.** I export a report.
- Versions: *Full* (for management and the authority, marked "Contains sensitive data") and *Worker version* (section 2.10).
- Contents: company, period, headcount, seven measures, categories, recorded reasons (Full only), method and every setting with its label, excluded workers and why, checklist 2.11, name and date for management confirmation, not-legal-advice sentence.
- Prints cleanly to A4 from the browser. CSV of measures. Saving a snapshot freezes figures and settings; later edits do not change it.
- User records the submission date; the app shows the six-month date.
- Text cells in CSV starting with `=`, `+`, `-`, `@`, tab or carriage return are escaped. Numeric cells stay numeric.

**S12 Information requests.** I log a request and produce the reply.
- Fields: worker code, date received, channel (worker, representative, equality body). Due date as in 2.9. States: open, due within 14 days, overdue, answered.
- Printable letter as in 2.9 and 2.10, plus a printable yearly notice to all staff (7(3)).
- If the worker rows were deleted by retention, the request says so and cannot produce figures.

**S13 Privacy controls.** P1-P9, plus a log of imports, exports, deletions and setting changes with no pay values.

**All screens.** Empty, loading and error states that say what to do next. Usable at 360 px wide; tables scroll inside their own area. Keyboard use throughout, visible focus, WCAG AA contrast. Women and men are told apart by shape and label as well as colour.

## 5. Sample data

180 fictional workers, generated by a committed script with a fixed seed and saved as a committed CSV. No real names. Must contain: 12-16 job titles in 6-8 categories; about 20% part-time; about 55% with variable pay; some mid-year starters; two sites; performance and start date. Exactly 3 flagged categories under default settings: one clearly explained by site, one not explained by anything, one where women are paid more. One category with fewer than 5 men, one with a single sex, and one between 4.5% and 5%. A test checks these properties.

## 6. Out of scope

Payroll integrations, filing with authorities, country-specific forms, salary benchmarks, regression analysis, job applicant duties (Art. 5), running a full joint pay assessment, team accounts, worker logins, email sending, billing (do not show buy buttons or prices), languages other than English, currency conversion, dark mode.

## 7. Success test

A new user, with the sample CSV and no help, reaches a printed report with one recorded reason and one saved scenario in under 15 minutes.
