# Lesson material — engineering notes

## What a lesson is made of

**Audience:** Contributors adding a kind of material, or changing how a lesson
is edited.

**Public surface:** `lesson_blocks` in `src/db/schema/content.ts`;
`LessonBlockContent` in `src/fixtures/types.ts`; `readBlock` in
`src/server/teaching/material.ts`; the actions in
`src/server/teaching/material-actions.ts`; `MaterialEditor` in
`src/components/olive/teaching/material-editor.tsx` and `LessonBlock` in
`src/components/olive/lesson/lesson-block.tsx`.

**What a reader must understand:** A block has a `kind` and the `data` that
kind needs: `text` holds a document, `video` a link, `embed` a link and a title,
`image` a description, and `file` a label. The file behind the last two is the
block's `file_id`. The database checks the kind and nothing inside `data`; `readBlock` is the only
thing that does, so every write goes through it. A new kind is a member of
`LessonBlockContent`, a case in `readBlock`, a case in `LessonBlock`, a form in
the editor, and the two lists of kinds in the schema.

A lesson has one video at most, held by a partial unique index. Deleting the
video deletes the transcript, whose times are into that video.

**Gotchas:** Saving a block sends the `version` the form was opened with, and is
refused if the block has been saved since. The refusal leaves the text in the
form, so it can be copied out before reloading.

**Why it is this way:** `docs/adr/0006-lesson-material-as-blocks.md` covers the
blocks and the editor. One video, because a transcript line, a note's moment
and the place a student got to are all a number of seconds into _the_ video; a
second one would leave each of them ambiguous. A lesson with two videos is two
lessons.

**Wiki page this feeds:** Architecture-Overview.md

## Formatted text

**Audience:** Contributors adding formatting, or showing formatted text
somewhere new.

**Public surface:** `RICH_TEXT` and `parseRichText` from `src/lib/rich-text.ts`;
`RichTextField` in `src/components/olive/form/rich-text-field.tsx`;
`RichTextView` in `src/components/olive/lesson/rich-text-view.tsx`; the
`.rich-text` styles in `src/app/globals.css`.

**What a reader must understand:** The text is stored as a document, not as
HTML. `RICH_TEXT` lists what a document can contain, and the editor, the check
on save and the page a student reads all use that one list. `parseRichText`
rebuilds what the browser sent from the schema, refuses anything the schema does
not have, and refuses a link that is not `http`, `https` or `mailto`.
`RichTextView` turns the document into React elements.

**Gotchas:** `RichTextView` is a server component, so the editor's code is not
sent to a student. Importing `RichTextField` into a learner screen would.

**Why it is this way:** A lesson is written by one person and read by many, so
markup that ran as script would run as every student in the course. With no HTML
stored and none ever set on the page, there is nothing to sanitize and no
sanitizer to keep current.

**Wiki page this feeds:** Architecture-Overview.md

## Playing a video

**Audience:** Contributors changing the player or adding a place videos can come
from.

**Public surface:** `LessonVideo`, and `LessonVideoProvider`, `useLessonVideo`
and `SeekButton` from `video-context.tsx`, all in `src/components/olive/lesson/`;
`parseVideoLink` and `webAddress` from `src/lib/video-link.ts`; `parseTranscript`
and `toCaptions` from `src/lib/transcript.ts`; `savePosition`.

**What a reader must understand:** A video file plays in the browser's own
element under Olive's controls. YouTube and Vimeo play through
`youtube-video-element` and `vimeo-video-element`, under theirs. All three give `LessonVideo` the same media element interface, so
starting where the student left off, saving the place and jumping to a time are
written once.

The place is saved when playback has moved fifteen seconds since the last save,
when it pauses, when the tab is hidden and when the page is left. A save that
fails says nothing: the next one carries the same news. The educator's preview
passes no `lessonId`, which is what stops it saving anything.

The transcript and the notes reach the video through `LessonVideoProvider`,
because they are in another part of the page and rendered on the server.
Captions are made from the transcript, so a video with one has both.

**Gotchas:** Until its metadata has loaded, an element reports its position as
zero, and one from another site can go on doing so until it plays. Believing
that would overwrite the saved place with the start.

YouTube is given the saved place in its address. Moving it there once loaded
starts it playing and replaces its picture and play button with a blank frame.

YouTube is asked for through `youtube-nocookie.com`, its privacy-enhanced
address, so what is watched here does not shape the student's own feed. It is
not free of cookies: the script that controls the player comes from
`youtube.com` and sets them when the lesson opens. The stored link stays the
ordinary one, because that is the one an educator recognizes.

YouTube's frame often stays black in a headless browser. Check it in a visible
one.

**Why it is this way:** YouTube's terms forbid covering its player, so Olive's
controls are drawn over files only. Each player is fetched only for a lesson
that uses it. They are used directly rather than through a wrapper such as
`react-player`, which sets speed and volume back to normal on every render and
so undoes what a student chose in YouTube's own controls.

**Wiki page this feeds:** Architecture-Overview.md

## Pages from other sites

**Audience:** Contributors changing what can be embedded.

**Public surface:** the `embed` cases of `readBlock` and `LessonBlock`.

**What a reader must understand:** The page is framed with `sandbox`, which lets
it work and does not let it navigate the student's own tab. A link to open it in
a new tab is always beside it, because many sites refuse to be framed and the
browser gives no reliable sign that one has.

**Why it is this way:** A page from Olive's own address is refused. Framed, it
would be signed in as the student and share an origin with the page around it,
and the sandbox could not hold it.

**Wiki page this feeds:** none

## What a student does in a lesson

**Audience:** Contributors adding something a student can change.

**Public surface:** `openLesson` from `src/server/queries/enrollment.ts`;
`requireOpenLesson` from `src/server/learning/access.ts`;
`completeLesson`, `reopenLesson`, `savePosition`, `addNote`, `updateNote` and
`deleteNote` from `src/server/learning/lesson-actions.ts`; the `addNote`
operation in `src/server/operations/notes.ts`; `LessonActions`,
`NotesPanel` and `NoteComposer`.

**What a reader must understand:** `openLesson` decides whether someone
can open a lesson at a given moment. An action that writes for itself reaches it
through its first line, `requireOpenLesson(form.get('lessonId'))`; `addNote` asks
only who is signed in, and its operation calls `openLesson`. Either way it
answers as `getLesson` does: not enrolled, still a draft, or not yet released is
a lesson that does not exist. Every row after that is found by the person's id as well as its own, because two
students in one course both pass the gate.

A note belongs to the moment its writing began, not the moment it was saved. In
a lesson with no video it belongs to the lesson as a whole and has no time.

**Why it is this way:** Completing is the student's own statement, and can be
taken back. Reaching the end of a video does not do it for them, because a
lesson may have more in it than the video. The completed time and the place in
the video are separate facts, so taking back a completion keeps the place.

**Wiki page this feeds:** Architecture-Overview.md
