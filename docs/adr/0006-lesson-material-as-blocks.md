# 6. Store lesson material as ordered blocks

Status: Accepted

## Context

A lesson can hold text, a video and pages from other sites, in whatever order
its educator chooses, and more kinds will follow. Formatted text is written by
one person and shown to everyone in the course, so storing it as HTML would mean
trusting, or sanitizing, markup that arrives from a browser. The editor for it
is one of the harder things to build well: keyboard, screen readers, pasting and
undo all have to work.

## Decision

A lesson is a list of rows in `lesson_blocks`, each with a kind and the data
that kind needs. Formatted text is a structured document checked against one
schema, and is shown by turning that document into React elements.

The editor is TipTap, using only its MIT-licensed packages. Its paid extensions
are not used.

## Consequences

- A new kind of material needs no new table.
- What is inside a block is checked in application code rather than by the
  database, so every write has to go through that check.
- No HTML is stored or set on a page, so there is no sanitizer to maintain.
- The editor, the check and the reader's page share one list of what text can
  contain. Taking something off that list needs a migration for the documents
  that already use it.
- One person edits a block at a time: a second save is refused rather than
  merged. Editing together would build on the same document format.
