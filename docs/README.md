# Documentation

| Directory | Audience | Lifecycle |
|---|---|---|
| `wiki/` | Public — contributors, self-hosters | Published to the GitHub wiki by CI on every push to `main` that touches `docs/wiki/` |
| `adr/` | Maintainers | Append-only; a changed decision is superseded by a new file, never edited in place |
| `notes/` | Contributors, documentation tooling | Appended to as each area of the codebase is built; consolidated into `wiki/` once a related set of areas is in place |

## How documentation gets written

Reference material — conventions, environment variables, adapter guides —
ships in the same commit as the code it describes, because it goes stale
invisibly otherwise.

Narrative material — guides and overviews — is written in batches, once a
related set of areas has landed, consolidated from the accumulated notes
rather than drafted alongside each individual change. Writing narrative
documentation inline with implementation tends to organize it around the
order the code was built rather than around how it is actually used.

Each area gets a notes entry as it is built, titled by subject rather than
by any internal tracking label. `docs/docs.test.ts` enforces coverage, the
required fields, and that every entry records its rationale.

## Publishing the wiki

`.github/workflows/publish-wiki.yml` mirrors `docs/wiki/*.md` into this
repository's GitHub wiki on every push to `main` that touches those files.

A GitHub wiki has no underlying git repository until the Wiki feature is
enabled and at least one page has been created through the web UI — this
is a property of how GitHub provisions wikis, not something a workflow can
do on your behalf. Before the workflow can push for the first time, enable
**Wiki** in the repository's settings, then open the **Wiki** tab and
create any page (its content does not matter; the next sync overwrites
it).

Until then the workflow's `git clone` step gets `repository not found`,
and the job logs a warning and succeeds rather than failing — a fork with
no wiki is the normal case, not a broken build. Any other clone error, and
any failure after the clone succeeds, still fails the job.

Once the wiki exists, run the workflow from the Actions tab — it declares
`workflow_dispatch` for exactly this, since otherwise the first
successful sync would have to wait for the next push that happens to
touch `docs/wiki/`.
