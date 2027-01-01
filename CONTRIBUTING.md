# Contributing to Olive

## Getting set up

```bash
pnpm install
cp .env.example .env
docker compose up -d --wait      # postgres, s3, mailpit
pnpm db:migrate
pnpm dev
```

## Before opening a pull request

```bash
pnpm check        # types, lint, formatting and unit tests
pnpm test:e2e     # the same browser tests the pull request runs
pnpm check:image  # after a change to how Olive is built or started; needs Docker
```

## Conventions

- Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`).
- TypeScript strict. No `any` in committed code.
- Brand values live only in `src/app/theme.css`. Never hard-code a hex
  value in a component — add or use a token.
- `DESIGN.md` is how a screen should look and read. Follow it, and hand it to
  any tool or agent that builds one. A token added to `theme.css` goes there
  too; a test compares them.
- Interface text lives in `src/i18n/messages/en/`, not in a component. Read it with
  `useTranslations` or `getTranslations`, and write a sentence with a value in it
  as one message. `pnpm lint` refuses text in the code, apart from the folders
  `eslint.config.mjs` lists; the wiki's Interface Text page says how.
- Icons come from `lucide-react` via `src/components/olive/icon.tsx`.
  Do not add bespoke SVG icons; the only hand-authored SVGs are the two
  brand illustrations in `src/components/olive/illustrations/`.
- No query reads or changes another institution's rows. Look a row up by an id
  from a request together with `org_id`, or with the course it has to be in. A
  new query, action, page or table fails `src/server/isolation.test.ts` until it
  is covered there; the Tenancy section of the wiki's Architecture Overview says
  how.
- A day or a time on screen, or typed into a form, is in the institution's time
  zone. Work it out with `src/lib/zoned-time.ts` and pass it the zone, as you pass
  `now`. Write it out with a format from `src/i18n/formats.ts`.
  `src/lib/date-safety.test.ts` fails on anything that reads UTC or the machine's
  clock instead, and the unit tests run in two zones in CI.
- External services sit behind an adapter in `src/server/adapters/`.
  Application code must not import a vendor SDK directly.

## Migrations

A migration runs while people are using the installation. Put
`SET lock_timeout = '5s';` at the top of every new one. `pnpm check` refuses a
change that would lock a table for long or remove something the running release
uses, and says what to write instead. `docs/wiki/Database-Migrations.md` has an
example of each. If a change is safe for a reason the check cannot see, say so
above the statement:

```sql
-- migration-check: allow table-rewrite because varchar to text rewrites nothing
```

## Issues and labels

Open an issue with the feature, bug or task form; each sets the issue type of
the same name. The labels are listed in `.github/labels.json`. After changing
it, run `pnpm labels --dry-run` to see the `gh` commands, then `pnpm labels` to
run them; this needs the GitHub CLI, signed in with write access. The script
creates and updates labels and never deletes one, so renaming a label in the file
adds a new one. An empty description leaves the one on GitHub as it is.

## The architecture map

`docs/architecture/model.c4` names every part of the code and every arrow
between them. Read it before a change that crosses parts, and run `pnpm map` to
see it drawn. If a change adds an import between two parts that had none, a test
fails until the arrow is on the map. Draw it only if the two parts should know
about each other, then run `pnpm map:wiki` and commit both.

## Pull requests

Every change lands on `main` through a pull request with green CI and one
approving review from a code owner. That is the workflow this project
expects; treat it as binding.

It is not yet enforced by the platform. The rules are written down in
`.github/rulesets/main.json`, and GitHub applies them only to a public
repository on its free plan. Until they are imported, the rule above holds by
convention, not by mechanism.

## Known gaps

- The Code of Conduct does not yet have a dedicated reporting address.
  Contact a maintainer directly through their GitHub profile
  ([@fsader](https://github.com/fsader), [@kpatel513](https://github.com/kpatel513))
  until one is published — see `CODE_OF_CONDUCT.md`.
