# Operations — engineering notes

## Writing an operation

**Audience:** Contributors adding a change, or calling one from something other
than a form.

**Public surface:** `Actor`, `Result`, `Refusal`, `ok`, `refused` and `invalid`
from `src/server/operations/operation.ts`; `answer` from `src/server/form.ts`;
`openLesson`, `openAssignment` and `taughtCourse` from `src/server/queries/`;
`day` from `src/lib/day.ts`; `startOf`, `endOf` and `movedTo` from
`src/lib/zoned-time.ts`; `addNote` from
`src/server/operations/notes.ts`, which is the one to copy.

**What a reader must understand:** An operation takes `(actor, input, now)` and
returns a `Result`. Its first statement looks up what the input names as the
actor and refuses with `not_found` when there is nothing, before the rest of the
input is looked at. For a change to the institution itself, such as its terms, it
checks that the actor is an administrator instead. Then it parses the input with
its own schema, refuses what the stored rows do not allow, and writes. One with no
use for the time names it `_now`, and is called the same way.

The action in front of it starts with `requireUser()`, reads the fields, and
returns `answer(result, (value) => t('…'))`. Reading a field means giving it its
type, such as an empty box becoming `null`; whether the value is acceptable is
the operation's question. The message for a success belongs to the action, and the
message for a refusal to the operation. Both name one in the catalogue: an operation
gives its key, such as `lesson.notes.blank`, as does its schema for each thing that
can be wrong, which for a line of text is `requiredText` and for formatted text
`richText`, both in `src/server/operations/text.ts`, and `answer` puts it into the
institution's language.
The actions in `src/server/teaching/` and `src/server/admin/` write out what they say
after a success instead.

An operation that reads a typed day, or works out which day it is, gets the
zone from `getInstitutionSettings(actor.orgId)`. It is stored, so the operation can
look it up, where `now` is not.

**How to use it:** Test an operation with plain values, against the in-process
database: `src/server/operations/notes.test.ts` mocks `@/db/client` and nothing
else. It also needs an entry in `src/server/isolation.test.ts`, where an id in
the input goes in `sends`, because the actor may have made it up.

An operation answers with the row it wrote or deleted. Where one call can do
several things, the answer says each: `enrollPeople` lists who was added, who was
there already and which addresses nobody has, and `saveMarks` gives each mark as
it was and as it is. `null` means there was nothing to take away.

**Gotchas:** Past `taughtCourse`, every other id is looked up together with the
course's id. For a category or an item, `NOT_IN_COURSE` is the refusal when it is
not there.

Returning a refusal from inside a transaction commits what was
already written, so refuse first. `not_found` without a message becomes the page
an unknown address gets; with one, the message is shown beside the button. Give
it a message only when the actor could open what the missing thing was in.

**Why it is this way:** `docs/adr/0009-operations-behind-server-actions.md`. The
check is in the operation rather than its caller so that a new caller cannot
leave it out, which is also how the read side works: a page asks who is signed
in, and its query decides what they may see. `operations.test.ts` beside the
operations checks the parameters, the first statement and the imports of each.

**Wiki page this feeds:** Architecture-Overview.md
