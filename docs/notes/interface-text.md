# Interface text — engineering notes

## Putting text on a screen

**Audience:** Contributors writing anything a person reads, and anyone moving a
folder into the catalogue.

**Public surface:** the catalogue in `src/i18n/messages/en/`; `getTranslations`
from `next-intl/server`, `useTranslations` and `useFormatter` from `next-intl`;
`ClientMessages` from `src/i18n/client-messages.tsx`; `render` from
`src/test/render.tsx` and `say` from `src/test/messages.ts`.

**What a reader must understand:** An async server component, an action or a route
handler awaits `getTranslations`, always after the line that checks who is there.
Every other component calls `useTranslations`, whichever side it runs on.

A client component can only read what its page sent. `common`, `form` and `shell`
are always sent. For anything else, the server component that draws it wraps it:

```tsx
<ClientMessages of={['lesson']}>
  <NoteComposer lessonId={lessonId} hasVideo={hasVideo} />
</ClientMessages>
```

Values that are not text stay out of the catalogue and out of the sentence until
the last moment. `durationParts`, `timeSince` and `fileSize` work out the numbers,
and `common.duration`, `common.ago` and `common.fileSize` put them into words, so
each rule is in one place:

```ts
common('duration', durationParts(lesson.durationSeconds))
```

A date is passed as a `Date` to a message that says `{date, date, deadline}`, or to
`format.dateTime(date, 'event')` when it stands alone. `deadline` and `event` are two of
the names in `src/i18n/formats.ts`. Never give either a time zone: the request has it.

A percentage is passed as a fraction to a message that says `{progress, number,
percent}`.

**How to use it:** Add the message to the file named after the area, under the
part of the screen it is in. Keys with the value of an enum in them, such as
`assignment.status.handed-in`, keep its spelling, so the code can write
``t(`status.${status}`)`` and the type check still covers every value. To move a
folder into the catalogue, take its line out of `ignores` in `eslint.config.mjs`,
run `pnpm lint`, and add its pages to `e2e/pseudo-locale.spec.ts`.

**Gotchas:** An apostrophe that stands before a `{` or a `<` in ICU quotes it. The
catalogue uses `’`, which means nothing to ICU. A message missing from what was
sent is drawn as its key; `src/i18n/client-messages.test.tsx` follows the imports
of every client component and fails when the server component that draws it does
not send what it reads. It looks at whole files, so a client file that exports
both something with words and something without is asked for both.

`next-intl/server` and `ClientMessages` work only inside a request.
`vitest.setup.ts` replaces them in every test with the English catalogue, set to
throw on a key that is not there.

**Why it is this way:** `docs/adr/0010-interface-text-in-a-message-catalogue.md`.

**Wiki page this feeds:** Interface-Text.md

## Keeping text out of the code

**Audience:** Contributors whose change was refused by `olive/no-literal-text`, and
anyone changing the rule.

**Public surface:** `eslint-rules/no-literal-text.mjs`; the folders it covers, in
`eslint.config.mjs`; `e2e/pseudo-locale.spec.ts` and `e2e/pseudo-locale.ts`.

**What a reader must understand:** The rule reports any letter in the text of an
element, or in a string that is a child of one. It reports any letter in a string
that fills something whose name says a person reads it, such as `label`,
`aria-label` or `error`. Anywhere else it reports only what reads like a sentence
or a heading, since a list of classes is several words too. Strings that are
compared, imported, used as a key, thrown or given to `className` are not text. A key
that fills `message` is written `'lesson.notes.gone' satisfies MessageKey`, which tells
the rule what it is and has the type check prove it.

The browser test finds what the rule cannot. It runs on a server whose
institution has the locale `ar-XB`, where the catalogue is accented and the demo's
names and lessons are written in Greek letters. A plain letter on a screen, or in
a label that is read out, came from the code.

**Gotchas:** The browser test passes over the names of months and days, `AM`, `PM` and
`UTC`, because dates are written by `Intl` and not by the catalogue. It also passes over
the ids of receipts, links to `example.com`, and the shortcut
the toast library adds to its own label. A new table or column that people write in
has to be added to `WRITTEN` in `e2e/pseudo-locale.ts`, or its English content fails
the test.

**Why it is this way:** The rule is fast and runs as somebody types, and covers
screens no test opens. The browser sees what was drawn, wherever it came from.
Greek content was chosen over ignoring the content, because a list of things to
ignore would also hide an English word that happens to be on it.

**Wiki page this feeds:** Interface-Text.md

## The language of the document

**Audience:** Contributors working on the root layout or on right-to-left layout.

**Public surface:** `currentInstitution` from `src/i18n/institution.ts`;
`directionOf` from `src/lib/locale.ts`; `catalogueFor` from
`src/i18n/catalogue.ts`; `src/i18n/request.ts`, which also gives next-intl the time
zone and the formats for dates.

**What a reader must understand:** `lang` and `dir` on `<html>` come from
`organizations.locale`. `directionOf` asks the runtime's own locale data, so
Arabic, Hebrew, Persian and Urdu read from right to left, and so does any other
language whose script does. The layout is written with start and end, so `dir` is
all it needs to turn round. `DirectionProvider` in the root layout hands the same
answer to the components that work out a side in code.

The words come from `catalogueFor`, which may answer with English for a locale
that has no catalogue, and always answers with the locale to format them in.

**Gotchas:** The root layout is also what the error page is drawn inside.
`currentInstitution` therefore answers with English when it cannot reach the
database, rather than failing where nothing could be shown.

**Why it is this way:** `lang` is a fact about the institution and decides the
reading direction, and both hold whether or not there is a translation.

**Wiki page this feeds:** Interface-Text.md
