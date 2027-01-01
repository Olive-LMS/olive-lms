# Architecture Map — Engineering Notes

Reference facts about the model of the system and the checks that keep it true.

## The model

**Audience:** contributor
**Public surface:** `docs/architecture/{specification,model,views}.c4`; scripts
`map`, `map:wiki`
**What a reader must understand:** `model.c4` is the only place a part or an arrow
is written. `views.c4` chooses which of them each diagram shows, and
`specification.c4` says what the kinds and tags mean. A part's `path` is the
directory or file it covers. A directory with other parts inside it covers only
its own files, so a new directory under `src/server/` or `src/app/` belongs to
nothing, and the tests fail, until the model says what it is. `uses` arrows are
imports that survive compilation; type-only imports do not count. `references`
arrows are foreign keys. An arrow with no kind is something a person or a network
does, and nothing checks it.
**How to use it:** `pnpm map` opens the diagrams in a browser and follows edits.
A coding agent can query the same model instead of reading the files, through
LikeC4's MCP server: `npx -y @likec4/mcp`.
**Gotchas:** A part tagged `shared` has no arrows drawn to it, because nearly
everything uses it. `declared` means an adapter interface with nothing behind it,
and `unused` means code that works and that nothing calls; both tags fail the
tests once they stop being true. `pnpm map` downloads the viewer, which declares
Node 22.24 or later, a floor every release in this repository's range clears.
**Why it is this way:** `docs/adr/0008-architecture-as-code.md`.
**Wiki page this feeds:** Architecture-Map.md

## The wiki page

**Audience:** contributor
**Public surface:** `renderWikiPage()` in `docs/architecture/wiki-page.ts`
**What a reader must understand:** `docs/wiki/Architecture-Map.md` is written by
`pnpm map:wiki` and never by hand. A view missing from the list of sections stops
the page being written, so a new one cannot be left off by accident.
**Why it is this way:** LikeC4 can write Mermaid itself, but it draws a flow as an
ordinary graph, which loses the order of the steps. Drawing from the model keeps
flows as sequence diagrams.
**Wiki page this feeds:** Architecture-Map.md
