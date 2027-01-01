# Assignments and files — engineering notes

## Handing work in

**Audience:** Contributors changing what a student can hand in, or when.

**Public surface:** `assignments`, `submissions` and `submission_files` in
`src/db/schema/assessment.ts`; `closesAt`, `isLate`, `handInWindow` and
`handInStatus` from `src/server/derive/hand-in.ts`; `openAssignment` from
`src/server/queries/assignment.ts`; the `handIn` operation in
`src/server/operations/hand-in.ts`, and the action of the same name in
`src/server/learning/assignment-actions.ts`; the `saveAssignment` and
`stopCollecting` operations in `src/server/operations/assignment-settings.ts`, and
their actions in `src/server/teaching/assignment-actions.ts`.

**What a reader must understand:** An assignment is not a thing of its own. It
is a row beside a grade item saying that students hand something in for it: which
kinds of work it takes, what happens to late work, and how many attempts there
are. The title, due date, points and marks stay on the grade item, so an item
without that row is one an educator only marks.

Each hand-in is a new `submissions` row and none is ever changed. Whether it was
late, whether another is allowed and whether one is missing are worked out from
the times, never stored, so moving a due date changes all three at once.

The operation leaves out a kind of work the assignment does not take, and then
refuses when nothing is left. An answer without a word in it is no answer, so a
file or a link can be handed in beside it. An answer that cannot be read refuses
the whole hand-in, whatever is beside it, because leaving it out would lose what
the student wrote. The attempts are counted while the student's
enrollment is held, and the files are claimed in the same transaction, so a
hand-in is stored whole or not at all.

**Gotchas:** A deadline is shown to the minute, so all of that minute is in time.
The rules in `hand-in.ts` compare instants and need no zone: the institution's went
into `due_at` and `late_until` when they were saved.
The input says which attempt it is, and `handIn` refuses one that has already been
made; without that, pressing the button in two tabs would use up two attempts.

**Why it is this way:** Olive has one place where a course's marks are
decided. A second one for assignments would have to be kept in agreement with it.
Attempts are kept because a student has to be able to show what they handed in
and when.

**Wiki page this feeds:** Architecture-Overview.md

## Uploading a file

**Audience:** Contributors adding a file to another form.

**Public surface:** `FileField` in `src/components/olive/form/file-field.tsx`;
`POST /api/files?course=<id>` in `src/app/api/files/route.ts`; the `uploadFile`
operation in `src/server/operations/files.ts`; `FileOwner`, `mayUpload`,
`storeFile`, `claimFiles` and `sweepFiles` from `src/server/files/files.ts`;
`files` in `src/db/schema/files.ts`.

**What a reader must understand:** A file is uploaded as soon as it is chosen,
before the form it is part of is sent. The form then sends only its id. Until
an operation claims it, the file is part of nothing.

Every file has an owner, which is not the same as being part of something: a
`FileOwner` is a course, a person or the institution, given when the file is
uploaded and never changed. `mayUpload` says who may upload for each. A course's
file comes through the route; a person's or the institution's is kept by
`uploadFile`, which takes the bytes as a stream and refuses as any operation does.
No route or screen calls it.

Files are taken with `claimFiles`, inside the transaction that records
what they are now part of. It returns null unless this person uploaded every
one of them for the owner it is given and none is in use, so an id copied from
somebody else's page gets nowhere, and a picture of a person cannot be handed in
as work.

`sweepFiles` removes files that have been part of nothing for a day. That covers
a form nobody sent, and a file whose block in a lesson has been deleted. Recording
an upload adds a job that runs it, in the same transaction. The job sweeps the
course or the institution's own files, whichever the upload was for. After a
person's file it sweeps those of every person in the institution, because somebody
who uploads one picture may never upload again.

**Gotchas:** A new table that refers to files has to be added to `unclaimed` in
`src/server/files/files.ts`, or the sweep will delete the files in it. None
refers to a person's or the institution's yet, so every one of those goes after a
day. Deleting the row of a course or a person deletes the rows of their files and
leaves the bytes in storage. Deleting a person also deletes the rows of files they
uploaded for somebody else, a course or the institution.

**Why it is this way:** Sending the file first shows its progress on its own and
means a form that is refused does not send a hundred megabytes again. The body of the request is the file itself rather than a
form, so it can be written to storage as it arrives. Its name comes in a header
of our own, which a page on another site cannot send without permission.

The owner is a kind and a reference for each kind that needs one, rather than one
column holding any id, so that each is a real foreign key. `files_owner_check`
refuses a row whose reference is not the one its kind has. The institution has no
reference of its own, because a second copy of `org_id` could disagree with the
first. `owner_kind` is `course` unless a row says otherwise, and the check refuses
that for a row without a course.

**Wiki page this feeds:** Architecture-Overview.md

## Reading a file

**Audience:** Contributors showing files somewhere new.

**Public surface:** `GET /api/files/<id>` in `src/app/api/files/[file]/route.ts`;
`readableFile` from `src/server/files/files.ts`; `IMAGE_TYPES`, `fileHref` and
`fileSize` from `src/lib/files.ts`; `FileLink` in
`src/components/olive/file-link.tsx`; `byteRange` from
`src/server/files/byte-range.ts`.

**What a reader must understand:** `readableFile` is the whole of the rule. A
file is only ever found within the reader's own institution, and there the person
who uploaded it can read it. Who else can depends on its owner:

- **A course's:** whoever runs the course, and for a file in a lesson anyone who
  could open that lesson now.
- **A person's:** that person. An administrator is refused like anyone else.
- **The institution's:** everyone signed in there, claimed or not.

A classmate asking for somebody's hand-in is told there is no such file, as they
are for one that never existed. So is anybody who is not signed in, whatever the
file.

Only the picture types in `IMAGE_TYPES` are shown in the page. Everything else is
downloaded.

A `Range` header that asks for one part of a file gets that part, so a video
player can seek without fetching what comes before. `byteRange` reads the header:
a part that starts past the end is refused with 416, and a request for several
parts, or one it cannot read, gets the whole file. An `If-Range` that is not the
file's `etag` gets the whole file too. Who may read the file is settled first, on
every request, so a range tells a stranger nothing, not even the size.

**Gotchas:** Next.js answers `HEAD` by calling `GET` and dropping the body, and
drops it too when the browser left before the route answered. It cancels neither,
so the route does: a `HEAD`, or a request whose `signal` is aborted by the time
storage answers, gets the headers and no body. `HEAD` still opens the file, so a
file whose bytes are missing is a 404 for both.
`src/app/api/files/[file]/route.test.ts` counts what is left open.

**Why it is this way:** Whoever uploaded a file chose what is in it. An HTML page
or an SVG opened from Olive's own address could run script as the person reading
it, so nothing is ever served as a page: the type is one of a short list or none,
the browser is told not to guess, and a policy on the response forbids scripts.

A person's file may be a picture of them or something sent in a message, and
nothing about the file says which. So it starts private, and a feature that shows
one to others adds that to `readableFile` through the row that claimed the file,
as a lesson does for its blocks.

The institution's files are for its members and not for the public. What they are
for, such as a logo, is on everyone's screen, so there is no member to keep one
from. Before somebody signs in no institution is known, so there is no logo to
show, and the route can go on refusing every stranger. An email can carry the logo
as an attachment.

**Wiki page this feeds:** Architecture-Overview.md

## Storage

**Audience:** Self-hosters, and contributors adding a kind of storage.

**Public surface:** `ObjectStorage` in `src/server/adapters/types.ts`;
`createStorage` and `getStorage` from `src/server/adapters/storage/index.ts`;
the `STORAGE_*`, `S3_*` and `UPLOAD_MAX_MB` variables.

**What a reader must understand:** Storage holds bytes under a key, gives back
all of them or one run of them, and knows
nothing else. Names, sizes, types and who may read them are in the database.
`index.ts` wraps every implementation with two checks they would otherwise each
need: a key cannot lead out of its folder, and a stream has to hold as many bytes
as it said.

**Gotchas:** A connection that drops can look like a file that ended. An
implementation has to leave nothing behind when the stream it is given fails;
the shared suite in `storage.test.ts` checks that, and runs against a real
S3 service when `S3_TEST_ENDPOINT` is set.

A browser can leave at any point of a download, and a video player does so on
purpose. Both implementations turn a Node stream into the web stream a response
needs with `webStream` in `src/server/adapters/storage/web-stream.ts`, which
closes the file or connection when the reader goes. Do not use `Readable.toWeb`,
or the S3 client's `transformToWebStream`, which calls it. Cancelled just after it
asked for more, `Readable.toWeb` destroys the Node stream, which still emits what
it had read ahead, and puts that into a web stream that is already closed. That
throws `Invalid state: Controller is already closed` where nothing can catch it.

The fault is in `Readable.toWeb` and not in the S3 client. A file on disk has it,
and so does a whole object from S3, because the client wraps the response in a
stream that verifies its checksum. `Range: bytes=0-` is a whole object when the
service sends the checksum with it. Any other range is the bare HTTP response,
whose data listeners Node removes when it is abandoned.

Whoever calls `get` has to read the stream to its end or cancel it. One that is
merely dropped keeps its file or connection open until it is garbage collected.
Node warns when that happens to a file. The S3 client opens at most 50
connections, so 50 dropped streams leave every later download waiting.

**Why it is this way:** `docs/adr/0007-files-pass-through-the-application.md`.

**Wiki page this feeds:** Adapters.md
