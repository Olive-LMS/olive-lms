---
version: alpha
name: Olive
description: A calm, rounded, green-on-white learning platform that people can read for hours, in light and dark.
colors:
  olive: '#51b688'
  olive-dark: '#178654'
  olive-mint: '#8edab7'
  olive-pale: '#e6f5ee'
  accent-navy: '#011948'
  accent-yellow: '#ffc82c'
  accent-blue: '#3e7bfa'
  pill-dark: '#555770'
  pill-dark-foreground: '#ffffff'
  pill-grey: '#d6dee7'
  pill-grey-foreground: '#011948'
  pill-blue: '#0050a3'
  pill-blue-foreground: '#ffffff'
  pill-yellow: '#ffc82c'
  pill-yellow-foreground: '#011948'
  light:
    background: '#ffffff'
    foreground: '#1c1c28'
    card: '#ffffff'
    card-foreground: '#1c1c28'
    popover: '#ffffff'
    popover-foreground: '#1c1c28'
    primary: '#178654'
    primary-hover: '#0f6b42'
    primary-strong: '#0f6b42'
    primary-foreground: '#ffffff'
    secondary: '#8edab7'
    secondary-foreground: '#1c1c28'
    secondary-hover: '#6fc9a0'
    muted: '#f6f8fa'
    muted-foreground: '#555770'
    muted-foreground-subtle: '#707081'
    accent: '#e6f5ee'
    accent-foreground: '#0f6b42'
    destructive: '#d32f2f'
    destructive-foreground: '#ffffff'
    destructive-hover: '#b71c1c'
    border: '#e4e4eb'
    input: '#87889b'
    input-border: '#87889b'
    ring: 'rgba(81, 182, 136, 0.32)'
    accent-blue-strong: '#0050a3'
    planner-stripe: 'rgba(214, 222, 231, 0.2)'
    video-frame: '#1c1c28'
    video-scrim: '#2e2e40'
    video-scrim-foreground: '#ffffff'
    note-surface: '#fff8e5'
    note-body: '#dee3f4'
  dark:
    background: '#0f1117'
    foreground: '#e8eaf0'
    card: '#171a21'
    card-foreground: '#e8eaf0'
    popover: '#171a21'
    popover-foreground: '#e8eaf0'
    primary: '#6ecba0'
    primary-hover: '#8edab7'
    primary-strong: '#8edab7'
    primary-foreground: '#0f1117'
    secondary: '#2f4a3e'
    secondary-foreground: '#d6f0e3'
    secondary-hover: '#3b6353'
    muted: '#1c2029'
    muted-foreground: '#9ba1b0'
    muted-foreground-subtle: '#858a97'
    accent: '#1e2e27'
    accent-foreground: '#8edab7'
    destructive: '#f2585a'
    destructive-foreground: '#0f1117'
    destructive-hover: '#f57b7d'
    border: '#2a2f3a'
    input: '#6f7488'
    input-border: '#6f7488'
    ring: 'rgba(110, 203, 160, 0.38)'
    accent-blue-strong: '#5b9bff'
    planner-stripe: 'rgba(255, 255, 255, 0.06)'
    video-frame: '#22222e'
    video-scrim: '#3d3d54'
    video-scrim-foreground: '#ffffff'
    note-surface: '#2a2116'
    note-body: '#2e3344'
typography:
  page-title:
    fontFamily: Plus Jakarta Sans
    fontSize: 22px
    fontWeight: 800
    letterSpacing: -0.025em
  card-title:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: 700
  reading:
    fontFamily: Plus Jakarta Sans
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.65
  body:
    fontFamily: Plus Jakarta Sans
    fontSize: 14px
    fontWeight: 400
  label:
    fontFamily: Plus Jakarta Sans
    fontSize: 12px
    fontWeight: 700
  badge:
    fontFamily: Plus Jakarta Sans
    fontSize: 10px
    fontWeight: 700
    letterSpacing: 0.3px
rounded:
  xs: 8px
  sm: 12px
  md: 16px
  lg: 20px
  xl: 24px
  2xl: 28px
  3xl: 32px
  4xl: 40px
  pill: 999px
spacing:
  tight: 8px
  snug: 12px
  gap: 16px
  card: 20px
  sidebar: 88px
  header: 64px
motion:
  press:
    duration: 150ms
    timingFunction: ease
  unfold:
    duration: 200ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: '{colors.light.primary}'
    textColor: '{colors.light.primary-foreground}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    height: 34px
  button-primary-hover:
    backgroundColor: '{colors.light.primary-hover}'
    textColor: '{colors.light.primary-foreground}'
  button-primary-dark:
    backgroundColor: '{colors.dark.primary}'
    textColor: '{colors.dark.primary-foreground}'
  button-neutral:
    backgroundColor: '{colors.light.card}'
    textColor: '{colors.light.foreground}'
    typography: '{typography.label}'
    rounded: '{rounded.pill}'
    height: 34px
  button-destructive:
    backgroundColor: '{colors.light.destructive}'
    textColor: '{colors.light.destructive-foreground}'
  button-destructive-dark:
    backgroundColor: '{colors.dark.destructive}'
    textColor: '{colors.dark.destructive-foreground}'
  card:
    backgroundColor: '{colors.light.card}'
    textColor: '{colors.light.card-foreground}'
    rounded: '{rounded.lg}'
    padding: '{spacing.card}'
  card-dark:
    backgroundColor: '{colors.dark.card}'
    textColor: '{colors.dark.card-foreground}'
  input:
    backgroundColor: '{colors.light.card}'
    textColor: '{colors.light.foreground}'
    typography: '{typography.body}'
    rounded: '{rounded.pill}'
    height: 40px
  badge-mint:
    backgroundColor: '{colors.light.secondary}'
    textColor: '{colors.light.secondary-foreground}'
    typography: '{typography.badge}'
    rounded: '{rounded.pill}'
  badge-mint-dark:
    backgroundColor: '{colors.dark.secondary}'
    textColor: '{colors.dark.secondary-foreground}'
  badge-dark:
    backgroundColor: '{colors.pill-dark}'
    textColor: '{colors.pill-dark-foreground}'
  badge-grey:
    backgroundColor: '{colors.pill-grey}'
    textColor: '{colors.pill-grey-foreground}'
  badge-blue:
    backgroundColor: '{colors.pill-blue}'
    textColor: '{colors.pill-blue-foreground}'
  badge-yellow:
    backgroundColor: '{colors.pill-yellow}'
    textColor: '{colors.pill-yellow-foreground}'
---

# Olive

## Overview

Olive is where people study and teach, often for hours and often on a phone. It
should feel calm and friendly: white cards on a pale canvas, generous rounding,
one green that means "go on", and very little else competing for attention.

It is built from [shadcn/ui](https://ui.shadcn.com) components on Tailwind. The
components live in `src/components/ui/` and take their whole appearance from
tokens, so they look like Olive without being rewritten.

The values above are a copy for tools and agents to read. The real ones are in
`@src/app/theme.css`, and a test fails when the two differ. In code, write the
Tailwind class for a token, such as `bg-card` or `text-muted-foreground`, and
never a value from this page. The reasoning behind each rule, with measured
figures, is in `@docs/wiki/Design-System.md`. Every component can be seen at
`/design-system`.

## Colors

The colours under `light` and `dark` are the same names in the two themes. A class
picks the right one by itself, so nothing in this codebase says `dark:`. The rest
do not change with the theme.

- **Surfaces.** `background` is the page, `card` is raised, and `muted` is
  receded.
- **Text.** Three strengths, each readable on all three surfaces: `foreground`,
  `muted-foreground`, `muted-foreground-subtle`.
- **Green.** `primary` fills a button or a progress bar. Green _text_ is
  `primary-strong`, because `primary` is too pale to read on `muted`.
- **Edges.** `input-border` outlines anything that can be operated. `border` is
  only a hairline between surfaces and is too faint to show where a control is.
- **Pills.** The four `pill-` pairs are used together, through `Badge`, and never
  mixed.
- **Brand palette.** `olive`, `olive-mint`, `olive-pale` and the `accent-` colours
  are for shapes that carry no text. Most are too pale to read or to be read on.
  `accent-blue-strong` is the exception: it is blue text.

To make something recede, put it on `muted`. Do not fade it: the
faintest text colour is already close to the lowest contrast people can read.

## Typography

One family, Plus Jakarta Sans, in weights rather than sizes. Titles are extra
bold and tight. Labels and buttons are small and bold.

Text someone reads at length, such as a lesson, an answer or feedback, uses
`reading` and the `.rich-text` styles. Everything else is `body`. Do not go
below 11px for anything someone has to read; `badge` is for a word or two of
status.

A page has one `h1`, and headings go down one level at a time.

## Layout

A rail at the start of the line, a header, and a pale canvas holding cards. Below
768px the rail becomes a bar along the bottom.

Lay a screen out for a phone first. Nothing may make the page scroll sideways at
375px: a wide table scrolls inside its own card. A row that holds text next to a
control needs `min-w-0` on the text, or a long title will push the control off
the screen.

**Some institutions read from right to left**, and for them the whole screen is its
mirror image. Write the start and the end of the line, never left and right:
`ms-`, `pe-`, `start-`, `border-s`, `rounded-e`, `text-start`, and
`insetInlineStart` in an inline style. `pnpm lint` refuses the others and names the
one to write. Four things it cannot see:

- `translate-x-` always moves along the screen. Give it its opposite, as in
  `translate-x-5 rtl:-translate-x-5`.
- Centre with `inset-x-0 mx-auto` or a grid. `start-1/2` with `-translate-x-1/2` is
  centred one way round only.
- A recording plays from left to right in every language. The controls of one are
  inside `dir="ltr"`.
- A value that ends in a sign, such as the grade `B+`, goes inside `dir="auto"`, or it
  is drawn as `+B`.

## Elevation & Depth

Depth separates a card from the canvas, and no more. Use `shadow-card` for small
things, `shadow-card-lg` for a page's cards, and `shadow-pop` for buttons and
menus. Do not stack shadows, and do not write one by hand.

A shadow never replaces an edge. A control that is the colour of its surface has a
border as well.

## Shapes

Cards are `lg`. A box inside a card is one step tighter, `md` or `sm`. Buttons,
badges and single-line fields are full pills. A field that holds several lines is
`md`, since a pill would cut into the text.

## Motion & Micro-interaction

Motion confirms something the person did: a button lifts by one pixel, a section
unfolds, a panel slides in from its edge, a menu grows out from its button. It is
short, and nothing moves by itself but a loading placeholder. Do not add an
animation that someone has to wait for.

Someone who has asked their device for reduced motion gets no movement at all:
every change is instant. One rule in `src/app/globals.css` covers everything, so
a component does nothing for it, and nothing may depend on an animation or a
transition to finish or to be understood.

## Voice & Content Strategy

Write the way a helpful colleague speaks. Short sentences, everyday words,
sentence case, no exclamation marks and no "please" or "oops". The words go in
`src/i18n/messages/en/`, not in the component.

- **Buttons say what happens:** "Hand in", "Save marks", "Add unit". Not
  "Submit", "OK" or "Continue".
- **One word for one thing.** A student _hands in_ work and an educator gives it a
  _mark_. A _course_ has _units_, and a unit has _lessons_.
- **An error says what to do next:** "Paste the whole link, starting with
  https://." Not "Invalid URL".
- **A success says what is now true:** "Saved. Students can see this now."
- **Empty screens say what will be there** and offer the way to add it.
- **Times are the institution's, and a deadline names the zone:** "Due Mon, Jun 15,
  11:59 PM GMT+4". The institution's locale orders it, so use a format from
  `src/i18n/formats.ts`.

## Components

Look for a component before building one, in this order:

1. `src/components/ui/`, for buttons, badges, cards, tables, tabs and the like.
2. `src/components/olive/`, for what is particular to Olive: the shell, forms,
   course and lesson pieces.
3. shadcn/ui, added with its command line tool. Keep its `data-slot` attributes
   and change its look only through tokens.

A few that are easy to miss:

- **Buttons.** One `olive` button per card, for the thing most people came to do.
  Everything beside it is `default` or `ghost`. `destructive` is for what cannot
  be undone, and asks first.
- **Forms.** `ActionForm` keeps what was typed when a save is refused, shows the
  reason beside the button, and announces success. `ActionButton` does the same
  for an action with nothing to type.
- **Icons.** From `@/components/olive/icon`, never from the icon package. An icon
  alone needs a label for screen readers.
- **Icons that turn over.** From right to left, `Icon` mirrors what points back or on
  along the line (`caret-left`, `caret-right`, `reply`, `send`, `undo`, `redo`,
  `logout`) and what draws lines of text from their edge (`list`, `bullets`,
  `quote`). Nothing else turns over: not media controls, clocks, checks or the logo,
  and not an icon with a digit or a letter in it. A new icon that belongs with the
  first two kinds goes in `MIRRORED` in `src/components/olive/icon.tsx`.

## Do's and Don'ts

- Do check every new screen in light and dark, at 1280px and at 375px, and from right
  to left.
- Do let every status be read as a word. Colour alone is not a status.
- Do reach everything with the keyboard, in the order it is on the screen.
- Don't write a colour, a shadow or a `dark:` class by hand. Add a token instead.
- Don't handle reduced motion in a component.
- Don't add a focus style. One in `src/app/globals.css` covers everything.
- Don't fade text to make it matter less.
- Don't edit a shadcn/ui component to change one screen.
