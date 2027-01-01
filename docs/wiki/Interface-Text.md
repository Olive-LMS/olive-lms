# Interface Text

Every word of the shell and the learner's screens is in a message catalogue, so an
institution can be given its own language without touching a component. English is
the one catalogue there is.

## Adding text

Messages are JSON files in `src/i18n/messages/en/`, one for each area of the
interface. The name of the file is the first part of the key:

```json
// src/i18n/messages/en/lesson.json
{
  "notes": {
    "add": "Add note",
    "tooLong": "Keep a note under {maximum, number} characters."
  }
}
```

Read them in a component:

```tsx
const t = useTranslations('lesson.notes')
return <Button>{t('add')}</Button>
```

An async page, a server action or a route handler uses
`const t = await getTranslations('lesson')`, after the line that checks who is
there.

Name a key for where the text is and what it does, not for what it says. The type
check fails on a key that does not exist.

## Sentences with values in them

Write the whole sentence as one message. Another language may need the words in
another order, or more than two plurals:

```json
"attemptsLeft": "You have {count, plural, one {# attempt} other {# attempts}} left."
```

Three ready messages in `common.json` put a value into words. Each has a function
that works out the parts:

| Message           | Reads                     | Filled in by                           |
| ----------------- | ------------------------- | -------------------------------------- |
| `common.ago`      | `5 mins ago`, `Yesterday` | `timeSince` in `src/lib/format.ts`     |
| `common.duration` | `40 min`, `1 hr 30 mins`  | `durationParts` in `src/lib/format.ts` |
| `common.fileSize` | `840 bytes`, `12 KB`      | `fileSize` in `src/lib/files.ts`       |

## Dates and times

A date is written by the institution's locale, in its time zone. Name the format
and give it the instant:

```json
"due": "Due {date, date, deadline}"
```

```tsx
t('due', { date: new Date(item.dueAt) })
```

On its own, outside a sentence, use `useFormatter`, or `getFormatter` in an async
page:

```tsx
const format = useFormatter()
return <span>{format.dateTime(new Date(event.startsAt), 'event')}</span>
```

The formats are in `src/i18n/formats.ts`:

| Format     | In `en`                       | In `en-GB`               |
| ---------- | ----------------------------- | ------------------------ |
| `deadline` | `Wed, May 20, 11:59 PM GMT+4` | `Wed 20 May, 23:59 GST`  |
| `event`    | `May 18, 7:00 PM`             | `18 May, 19:00`          |
| `day`      | `Wednesday, May 20, 2026`     | `Wednesday, 20 May 2026` |
| `time`     | `3:45 PM`                     | `15:45`                  |

`week`, `weekday`, `dayOfMonth` and `hour` are for the headings of the planner and
the dashboard.

## Client components

A page sends the browser only the messages its client components need. `common`,
`form` and `shell` are always sent. For any other file, wrap the client component
where a server component draws it:

```tsx
<ClientMessages of={['dashboard']}>
  <ContinueStrip lesson={lesson} />
</ClientMessages>
```

A test fails when one is missing.

## What stops text being written in the code

`pnpm lint` refuses it:

```
Interface text belongs in the message catalogue. Put "Save note" in src/i18n/messages/en …
```

`eslint.config.mjs` lists the folders the rule does not cover. Teaching,
administration and the sign-in pages are on it.

A browser test then opens the shell and the learner's screens for an institution
whose locale is `ar-XB`. That is a pseudo-locale: the English catalogue with every
letter accented, such as `Åðð ñöţé`. Any plain letter left on the screen was
written in the code. Set an institution's locale to `en-XA` to look at the same
thing reading from left to right:

```sql
UPDATE organizations SET locale = 'en-XA';
```

## Adding a language

1. Copy `src/i18n/messages/en/` to a folder named after the language, such as
   `ar`, and translate the values.
2. Add it to `CATALOGUES` in `src/i18n/catalogue.ts`.

Every institution whose locale is in that language then gets it, whatever the
region. One whose language has no catalogue gets English, with English plurals and
numbers.

The `lang` and `dir` of the page come from the institution's locale either way, so
Arabic, Hebrew, Persian and Urdu read from right to left, and the layout is mirrored
for them. The Design System page says how to keep it that way. Dates are written in
the language the words are in, and the month calendar on the planner is always in
English.
