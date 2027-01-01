# 10. Keep interface text in a message catalogue

Status: Accepted

## Context

An institution chooses its locale when it is set up. To be read in that language,
every word of the interface has to come from somewhere a translator can work,
and a sentence with a number in it has to follow that language's plurals.

Most screens here are server components, and the language belongs to the
institution rather than to the address, so there is no `/en/` in front of a page.

Libraries compared on 1 January 2027, each at its latest release:

| Library                   | Licence      | Released | Fit                                                                                                                         |
| ------------------------- | ------------ | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| next-intl 4.17            | MIT          | Dec 2026 | Made for the App Router. The same hook works on the server and in the browser. ICU messages. The locale may come from data. |
| react-intl 13 (FormatJS)  | BSD-3-Clause | Dec 2026 | The same ICU messages. Its hook is for the browser; on the server the application builds an object for each request itself  |
| i18next 27, react-i18next | MIT          | Dec 2026 | A plural is several keys rather than one message. Server and client are set up separately                                   |
| Lingui 6                  | MIT          | Dec 2026 | Written for its macros, which need a compiler plugin in the build and in the tests                                          |
| Paraglide 3               | MIT          | Dec 2026 | Compiles each message to a function, which has to happen before a type check or a test                                      |
| next-translate 3          | MIT          | Jun 2026 | Plurals by key suffix. A list of namespaces for each page is kept by hand                                                   |
| next-international 1.3    | MIT          | Oct 2024 | No release in two years                                                                                                     |

## Decision

Interface text is in `src/i18n/messages/<language>/`, in ICU MessageFormat, and is
read with next-intl: `await getTranslations('planner')` in a page or an action,
`useTranslations('planner')` in a component.

- **A file is an area of the interface**, and the first part of a key:
  `planner.json` holds `planner.*`. After that come the piece of the screen and
  what the text does there, in camel case: `lesson.notes.confirmDelete`. A key
  says where the text is, never what it says, so rewording it changes one file.
- **A sentence is one message**, with its numbers, plurals and choices inside it.
  Code never joins pieces of a sentence, because another language puts them in
  another order.
- **A query returns values, not sentences**: `{ unit: 'hour', count: 2 }` and not
  `2 hours ago`. An operation names a message rather than writing one, and the
  server action in front of it says it. This replaces what ADR 9 says about
  sentences being written beside the rules; the rest of it stands.
- **The browser gets what it needs.** A server component's words arrive in the
  markup. `ClientMessages` sends a client component the catalogue files it reads,
  and the root layout sends three to every page: `common`, `form` and `shell`.
- **`lang` and `dir` are the institution's.** When its language has no catalogue,
  the words, plurals and numbers are all English, because the plural rules of one
  language do not fit the sentences of another.

English is the one catalogue. Two pseudo-locales, `en-XA` and `ar-XB`, are made
from it while the server runs: every letter accented, so a string that did not
come from the catalogue stands out.

Text written in the code is refused by an ESLint rule of our own,
`eslint-rules/no-literal-text.mjs`. `eslint-plugin-i18next` is maintained, and
was not used because it passes over what is assigned to a constant in capitals,
which is how this code labels a set of states, and over a default parameter.

## Consequences

- A new language is a new folder and one line in `src/i18n/catalogue.ts`.
- A key that does not exist fails the type check, and throws in a test.
- Two people working on two screens edit two files.
- A screen with client components on it downloads about 13 kB more JavaScript, by the
  count `next build` prints. That is the library; the messages arrive with the page.
- Every page is rendered for each request, `/design-system` included, because the
  root layout asks whose institution it is for.
- Before someone signs in, no institution is known. Those pages are in English.
- Dates are written by next-intl, in the institution's time zone and the locale its
  words are in. The formats have names in `src/i18n/formats.ts`. The month calendar is
  the exception: `react-day-picker` names its months and days in English.
- Teaching, administration and the sign-in pages write their text in the code.
  `eslint.config.mjs` lists them, and a folder is converted by taking its line
  out and fixing what the rule reports.
- The rule reads text; it cannot know every string that will be shown. A word in
  lower case that reaches the screen through a variable passes it. The browser
  test in `e2e/pseudo-locale.spec.ts` catches that on the screens it opens.
