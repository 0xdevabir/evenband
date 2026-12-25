# EvenBand

EvenBand turns one payroll CSV into a draft EU gender pay gap report. It shows which groups of equal work have a gap of 5% or more, records the reasons, and prices the fix.

> EvenBand helps you prepare. It is not legal advice and does not decide whether you comply. National law may differ from the Directive: check your country's rules before you file or send anything.

Requirements are in [docs/PRD.md](docs/PRD.md) and the build order is in [docs/PLAN.md](docs/PLAN.md).

## Run it

Needs Node 22.18 or newer (built with 24) and pnpm 11. No `.env` file is needed.

```sh
pnpm install
pnpm dev        # http://localhost:3101
```

The first request creates `./data/evenband.db` (folder readable only by you) and applies the migrations.

For production: `pnpm build && pnpm start`.

## Environment

All optional. See `.env.example`.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_PATH` | `./data/evenband.db` | Where the SQLite file lives |
| `APP_ORIGIN` | the request's host | Public address, for example `https://pay.example.eu`. Used for the origin check and secure cookies |
| `DEMO_ENABLED` | `true` | `false` removes the sample company |
| `ALLOW_SIGNUP` | `true` | `false` stops new sign-ups |

## Checks

```sh
pnpm check      # typecheck, lint and tests
```

## Pinned versions

TypeScript is pinned to 6 and ESLint to 9. `eslint-config-next` 16.5 does not accept TypeScript 7, and one of the plugins it uses does not run on ESLint 10.

## Set a new password for someone

EvenBand sends no email. On the computer that runs it:

```sh
pnpm reset-password person@example.eu
```

It asks for the new password and signs that person out everywhere.
