# 9. Put every change in an operation, and keep server actions to the form

Status: Accepted

## Context

A server action takes a `FormData` and answers with a `FormState`. One that also
holds the rules for a change can only be used by a form. An API, a background job
or an import would have to imitate one, or keep a second copy of the rules.

ADR 1 routes every query and mutation through `src/server/queries/` and
`src/server/actions/`. The first is where queries are. There is no
`src/server/actions/`.

## Decision

A change is an operation: a function in `src/server/operations/`, called with
who is doing it, what they want and when.

```ts
addNote(actor: Actor, input: { … }, now: string): Promise<Result<Note>>
```

- **Actor** is the id, institution and role of a user. The operation starts by
  looking up what the input names as that actor, or by checking their role when
  the change is to the institution itself, so it is safe whoever calls it.
- **Input** is plain typed values. The operation checks them against its own
  schema, so every caller meets the same limits.
- **Result** is the value that was written, or a refusal. Something the
  operation did not expect is thrown.

A refusal has one of three codes:

| Code        | Meaning                                                     |
| ----------- | ----------------------------------------------------------- |
| `not_found` | There is no such thing, or the actor may not know of it     |
| `invalid`   | The input is wrong whatever else is true                    |
| `conflict`  | The input is fine, and what is stored does not allow it now |

`invalid` and `conflict` carry a sentence for the person. `not_found` carries one
only when the actor could open what the thing was in, such as a note deleted from
a lesson they are reading.

An operation reads no clock, form, session or cookie, and refreshes no page. It
refuses before it writes, because returning a refusal does not roll back a
transaction.

A server action is what connects a form to an operation. It asks who is signed
in, turns fields into input, calls the operation and passes the result to
`answer` in `src/server/form.ts`.

This corrects the directory names in ADR 1:

| What                    | Where                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------ |
| Queries                 | `src/server/queries/`                                                                      |
| Operations              | `src/server/operations/`                                                                   |
| Server actions, by area | `src/server/learning/`, `src/server/teaching/`, `src/server/admin/` and `src/server/auth/` |

The rest of ADR 1 stands.

## Consequences

- An API handler or a job calls the same function as the form, and gets the same
  access check, limits and refusals. The codes map onto HTTP statuses without
  reading the message.
- An operation is tested with plain values and a database. Nothing about Next.js
  has to be replaced first.
- One place knows who did what, to what and when, so a record of it can be
  written in the operation's own transaction.
- A change takes two functions where one would do for a form alone.
- Sentences for people are written on the server beside the rules, in one
  language. A caller that wants its own words has only the code to go by.
- A refusal reports the first thing wrong, not everything.
- `addNote` is the pattern to copy. An action that still holds its own rules
  opens with a gate that looks up the course, or checks the person's role.
  `src/server/action-access.test.ts` accepts an action that asks only who is
  signed in when it hands that person to an operation and does not use the
  database itself.
- `src/server/operations/operations.test.ts` reads the source of every operation
  and fails on one that takes other parameters, does not check first, or imports
  Next.js, the request clock, the form helpers or the session.
