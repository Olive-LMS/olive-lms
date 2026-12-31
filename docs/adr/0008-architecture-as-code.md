# 8. Keep the architecture map as code, checked against the code

Status: Accepted

## Context

A drawing of the system is the quickest way into it, for a person and for a
coding agent alike. A drawing kept as a picture is out of date after the next
change, and nobody can tell by looking. An agent cannot read a picture reliably
or change it at all.

Mermaid renders on GitHub, but every Mermaid diagram stands alone. The same part
drawn in five of them is five things to keep in step.

## Decision

The architecture is one model in `docs/architecture/`, written in LikeC4's text
format. Every diagram is a view of that model.

`docs/architecture/architecture.test.ts` works out the imports, tables and foreign
keys from the source and fails when they differ from the model, in either
direction.

The wiki page is Mermaid, generated from the model, because GitHub does not render
LikeC4. The same test fails when it is out of date.

## Consequences

- An import between two parts that had none fails the tests until it is drawn, so
  a new dependency is something a reviewer sees.
- The map shows what is built. Plans do not belong on it, since the test would
  reject them.
- What an arrow says is still prose, and no test can tell whether it is right.
- The format is one more thing to learn, although a small one.
- LikeC4's parser is a development dependency. Its viewer is downloaded the first
  time `pnpm map` runs.
