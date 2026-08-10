import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Executes the WCAG contrast arithmetic the token layer is designed around.
 *
 * The ratios justifying `theme.css` are asserted here, at every pair listed
 * below, rather than left as prose in ADR 0002 for a reader to trust on
 * faith — a pair that drifts out of step with its stated floor fails the
 * build. The e2e axe scan does not close a different gap this file also
 * covers: axe's `color-contrast` rule evaluates *text* only, so focus
 * indicators and control boundaries (WCAG 1.4.11 non-text contrast, 3:1)
 * pass straight through it no matter what colour they are. Those are
 * checked here too.
 */

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

/** Comments carry example values and old hexes; none of them are live CSS. */
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const themeCss = stripComments(read('src/app/theme.css'))
const globalsCss = stripComments(read('src/app/globals.css'))
const videoStageTsx = stripComments(read('src/components/olive/lesson/video-stage.tsx'))

// ---------------------------------------------------------------- parsing

/** Every custom property declared in one flat selector block. */
function declarations(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  if (start === -1) throw new Error(`theme.css has no ${selector} block`)
  const body = css.slice(start + selector.length).split('}')[0]
  const out: Record<string, string> = {}
  for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out[name] = value.trim()
  }
  return out
}

const rootTokens = declarations(themeCss, ':root {')
const darkTokens = declarations(themeCss, '.dark {')

/**
 * Resolve a token for a theme. `.dark` only redefines what it changes;
 * anything it leaves alone still resolves to the `:root` value, because
 * `.dark` is a class on an ancestor rather than a separate stylesheet.
 * `var(--other)` indirections are followed so an alias (`--input` points at
 * `--input-border`) measures as the value it actually paints.
 */
function tokenValue(theme: 'root' | 'dark', name: string, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`--${name} resolves in a cycle: ${seen.join(' -> ')}`)
  const raw = (theme === 'dark' ? darkTokens[name] : undefined) ?? rootTokens[name]
  if (raw === undefined) throw new Error(`${name} is not defined in ${theme}`)
  const indirection = raw.match(/^var\(\s*(--[\w-]+)\s*\)$/)
  return indirection ? tokenValue(theme, indirection[1], [...seen, name]) : raw
}

type Rgb = readonly [number, number, number]
type Rgba = readonly [number, number, number, number]

/**
 * Parse a token value into channels. Only the two notations the token layer
 * actually uses are accepted — anything else throws rather than being
 * silently coerced into a colour that would pass.
 */
function parseColor(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{6})$/i)
  if (hex) {
    const n = hex[1]
    return [
      parseInt(n.slice(0, 2), 16),
      parseInt(n.slice(2, 4), 16),
      parseInt(n.slice(4, 6), 16),
      1,
    ]
  }
  const rgba = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i)
  if (rgba) {
    return [
      Number(rgba[1]),
      Number(rgba[2]),
      Number(rgba[3]),
      rgba[4] === undefined ? 1 : Number(rgba[4]),
    ]
  }
  throw new Error(`cannot measure contrast of "${value}" — unsupported colour notation`)
}

/** Source-over compositing of a translucent colour onto an opaque one. */
function composite(fg: Rgba, bg: Rgb): Rgb {
  const a = fg[3]
  return [0, 1, 2].map((i) => Math.round(a * fg[i] + (1 - a) * bg[i])) as unknown as Rgb
}

// ------------------------------------------------------------------- WCAG

/** sRGB channel linearization, per WCAG 2.x relative-luminance definition. */
function linearize(channel: number): number {
  const s = channel / 255
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

function relativeLuminance([r, g, b]: Rgb): number {
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
}

function contrastRatio(a: Rgb, b: Rgb): number {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * Measure a foreground token against a background token in one theme.
 * A translucent foreground is composited over its background first. A
 * translucent *background* is ambiguous — what sits behind it decides the
 * result — so it is rejected rather than guessed at.
 */
function ratio(theme: 'root' | 'dark', foreground: string, background: string): number {
  const bg = parseColor(tokenValue(theme, background))
  if (bg[3] !== 1) {
    throw new Error(
      `${background} is translucent (alpha ${bg[3]}) in ${theme}; ` +
        'what it is layered over decides the ratio, so this pair cannot be measured ' +
        'without naming that surface',
    )
  }
  const opaqueBg: Rgb = [bg[0], bg[1], bg[2]]
  const fg = parseColor(tokenValue(theme, foreground))
  return contrastRatio(fg[3] === 1 ? [fg[0], fg[1], fg[2]] : composite(fg, opaqueBg), opaqueBg)
}

/**
 * Measure a foreground token against a *composited* surface: an ordinarily
 * opaque `surface` token, painted at `alpha` (matching a Tailwind
 * `bg-<token>/<pct>` utility in source, since the alpha lives in the class
 * name rather than in the token itself), layered over an explicitly named
 * opaque `backdrop`. This is exactly the case `ratio()` refuses above — a
 * translucent background is ambiguous without naming what is behind it —
 * so naming the backdrop here removes the ambiguity instead of guessing
 * through it. `surface` itself must be opaque (alpha 1 in `theme.css`): it
 * is `ratio()`'s job to reject a background that is translucent by nature,
 * this function's job is only to apply the *additional* translucency an
 * opacity utility adds on top.
 */
function compositeRatio(
  theme: 'root' | 'dark',
  foreground: string,
  surface: string,
  alpha: number,
  backdrop: string,
): number {
  const backdropColor = parseColor(tokenValue(theme, backdrop))
  if (backdropColor[3] !== 1) {
    throw new Error(`${backdrop} is translucent in ${theme}; a backdrop must be opaque`)
  }
  const opaqueBackdrop: Rgb = [backdropColor[0], backdropColor[1], backdropColor[2]]
  const surfaceColor = parseColor(tokenValue(theme, surface))
  if (surfaceColor[3] !== 1) {
    throw new Error(
      `${surface} already carries its own alpha (${surfaceColor[3]}) in ${theme}; ` +
        'pass its opaque base token and the utility alpha separately',
    )
  }
  const compositedSurface = composite(
    [surfaceColor[0], surfaceColor[1], surfaceColor[2], alpha],
    opaqueBackdrop,
  )
  const fg = parseColor(tokenValue(theme, foreground))
  const fgRgb: Rgb = fg[3] === 1 ? [fg[0], fg[1], fg[2]] : composite(fg, compositedSurface)
  return contrastRatio(fgRgb, compositedSurface)
}

// ------------------------------------------------------------------ pairs

/** Foreground/background token pairs where the foreground is real text. */
const TEXT_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['--primary-foreground', '--primary'],
  ['--secondary-foreground', '--secondary'],
  ['--accent-foreground', '--accent'],
  ['--destructive-foreground', '--destructive'],
  ['--foreground', '--background'],
  ['--foreground', '--card'],
  ['--muted-foreground', '--muted'],
  ['--pill-dark-foreground', '--pill-dark'],
  ['--pill-grey-foreground', '--pill-grey'],
  ['--pill-blue-foreground', '--pill-blue'],
  ['--pill-yellow-foreground', '--pill-yellow'],
  ['--video-scrim-foreground', '--video-scrim'],
  ['--foreground', '--note-surface'],
  ['--foreground', '--note-body'],
  // notes-panel.tsx: each note's timestamp label is text-primary-strong on
  // the panel's own bg-note-surface. --note-surface and --note-body are both
  // opaque (theme.css declares them as plain hex, no component ever applies
  // a Tailwind opacity suffix to either) — they belong here, in the ordinary
  // opaque-token-pair check, not in COMPOSITE_PAIRS below.
  ['--primary-strong', '--note-surface'],
  // grade-week.tsx: the week header's own verdict word is plain --foreground,
  // painted directly on the week's own container, which is --muted closed and
  // --border open. --border is elsewhere only ever a 1px hairline — theme.css's
  // own comment on it says WCAG 1.4.11 doesn't apply there — but here it is a
  // full painted surface with real text on it, which does need the ordinary
  // 4.5:1 text floor this pair checks.
  ['--foreground', '--muted'],
  ['--foreground', '--border'],
  // sidebar-rail.tsx: the active nav item's label, on the overhanging tab's
  // own bg-card. Listed as its own pair rather than folded into
  // ['--foreground', '--card'] above, even though the two foregrounds hold
  // equal values in both themes today: a later change to --card-foreground
  // alone would move this call site and nothing else, and this is the
  // assertion that would notice.
  ['--card-foreground', '--card'],
]

/**
 * `--accent-navy` is deliberately absent from the list above, and it is the
 * one raw palette colour where that needs saying. It carries text in exactly
 * one place — `score-ring.tsx`'s label pill, `bg-accent-navy` under a literal
 * `text-white` — where it is the *background*, brand-fixed, and self-contained
 * the same way the `--pill-*` pairs are: white on `#011948` measures about
 * 17:1 and neither side moves between themes, so no `.dark` value is missing
 * and no pairing here could drift. What it must never be is *text* over a
 * surface `.dark` redefines: on `--card` in dark it measures 1.02:1, which
 * is why the rail's active label takes `--card-foreground`, the pair
 * directly above, rather than the design's own navy.
 */

/** Every surface a control or a focus ring can land on in this app. */
const SURFACES = ['--background', '--card', '--muted'] as const

/**
 * Foreground tokens that must clear AA as text on *every* app surface.
 *
 * --primary is deliberately absent: it is a fill token. As text it is 4.31:1
 * on --muted, under AA. Button's `ghost` variant is safe only because it
 * swaps to --primary-hover exactly when its background becomes muted, which
 * is a coincidence of that one component, not a property of the token.
 * Primary-coloured text uses --primary-strong.
 */
const SURFACE_SAFE_TEXT = [
  '--muted-foreground-subtle',
  '--primary-strong',
  '--accent-blue-strong',
] as const

const SURFACE_SAFE_PAIRS = SURFACE_SAFE_TEXT.flatMap((token) =>
  SURFACES.map((surface) => [token, surface] as const),
)

/**
 * The alpha a component actually paints, read from its source.
 *
 * A hardcoded alpha here measures a surface nobody renders: reverting the
 * component to a failing value would leave this suite green, which is the
 * one thing a contrast suite must never do.
 */
function paintedAlpha(file: string, utility: string): number {
  const source = readFileSync(resolve(process.cwd(), file), 'utf8')
  const match = source.match(new RegExp(`${utility}/(\\d{1,3})\\b`))
  expect(match, `${file} no longer uses ${utility} with an opacity suffix`).not.toBeNull()
  return Number(match![1]) / 100
}

/**
 * Every composited surface in the codebase: an opaque token used at less
 * than full alpha (a Tailwind `bg-<token>/<pct>` utility) over a named
 * backdrop, with the foreground token that actually sits on it. `ratio()`
 * cannot measure any of these — the background is translucent by
 * construction — which is exactly why this list exists as a separate check
 * rather than folding into `TEXT_PAIRS`.
 *
 * Two more surfaces are deliberately not on this list, for reasons worth
 * recording so neither gets added later on the same reasoning that keeps
 * it off now. `video-stage.tsx`'s centre play button (`bg-white/12`) is the
 * only other translucent-and-visible surface in this codebase with
 * something painted on it, but it fails on two independent grounds: it is
 * `aria-hidden` and pulled out of tab order — a visual duplicate of the
 * transport bar's own play/pause button, and `theme.css`'s own comment on
 * `--video-frame-wash` already excludes it as carrying no meaning to
 * convey — and what sits behind it is `--video-frame-wash`, a multi-stop
 * gradient `parseColor()` cannot parse and this file has no business
 * approximating as a flat token just to force a number out of it. That
 * would be the exact failure mode this list exists to remove, dressed as a
 * composite instead of a hardcoded alpha. Its seek rail (`bg-white/15`)
 * has a clean opaque backdrop (`--video-scrim`) but no text or icon painted
 * on it at all — nothing for a foreground/surface pair to check. See the
 * "video stage seek rail state" describe block below for what the rail
 * actually needs (a 3:1 non-text check on its fill and thumb, not a 4.5:1
 * text check on the track). `--note-surface` and `--note-body` are also
 * excluded: both are opaque hex values in `theme.css`, no component ever
 * applies a Tailwind opacity suffix to either, so every pairing on them
 * (including notes-panel.tsx's `--primary-strong` timestamp label) is a
 * plain token pair in `TEXT_PAIRS` above, not a composite.
 */
const COMPOSITE_PAIRS: ReadonlyArray<{
  readonly name: string
  readonly foreground: string
  readonly surface: string
  readonly alpha: number
  readonly backdrop: string
}> = [
  {
    // dropdown-menu.tsx: DropdownMenuItem's destructive variant focus fill.
    // destructive/10 over --popover measures 4.28:1 in the light theme —
    // under AA — which is why the class reads destructive/5 instead.
    name: 'DropdownMenuItem destructive focus fill over --popover',
    foreground: '--destructive',
    surface: '--destructive',
    alpha: paintedAlpha('src/components/ui/dropdown-menu.tsx', 'bg-destructive'),
    backdrop: '--popover',
  },
  {
    // table.tsx: TableFooter's bg-muted/50, measured against --card as the
    // backdrop — the assumed common case for whatever surface a Table sits
    // on, not a guarantee the component itself makes or that any consumer
    // currently demonstrates.
    name: 'TableFooter bg-muted/50 over --card',
    foreground: '--card-foreground',
    surface: '--muted',
    alpha: paintedAlpha('src/components/ui/table.tsx', 'bg-muted'),
    backdrop: '--card',
  },
]

const THEMES = ['root', 'dark'] as const

/**
 * The token the base `:focus-visible` rule actually paints its outline in,
 * read out of globals.css rather than restated here — so replacing the
 * outline with a different token, or dropping back to `outline: none`,
 * fails this suite instead of quietly moving the indicator somewhere the
 * arithmetic below is no longer about.
 */
function focusIndicatorToken(): string {
  const rule = globalsCss.match(/:focus-visible\s*\{([^}]*)\}/)
  if (!rule) throw new Error('globals.css has no :focus-visible rule')
  const outline = rule[1].match(/outline\s*:\s*([^;]+);/)
  if (!outline) throw new Error(':focus-visible declares no outline')
  if (/\bnone\b/.test(outline[1])) {
    throw new Error(
      ':focus-visible sets `outline: none`. A box-shadow substitute is not painted ' +
        'in forced-colors mode, so keyboard focus disappears there entirely.',
    )
  }
  const token = outline[1].match(/var\(\s*(--[\w-]+)\s*\)/)
  if (!token) throw new Error(`:focus-visible outline "${outline[1].trim()}" is not a token`)
  return token[1]
}

/**
 * The colour token(s) `video-stage.tsx` actually declares in its own scoped
 * `focus-visible:outline-*` overrides, read out of the component's source
 * rather than restated here. `video-stage.tsx` paints its own transport bar
 * (`--video-scrim`) and is responsible for its own focus ring on top of it,
 * the same way `focusIndicatorToken()` above binds the page-level check to
 * whatever `globals.css` actually declares — so if this component's
 * override colour changes, drifts between its two controls, or is removed
 * entirely, this fails instead of continuing to assert a scenario the
 * component has moved past.
 */
function videoStageFocusOutlineTokens(): readonly string[] {
  const matches = [...videoStageTsx.matchAll(/focus-visible:outline-([a-z][a-z0-9-]*)/g)]
  if (matches.length === 0) {
    throw new Error('video-stage.tsx declares no scoped focus-visible outline override')
  }
  // Tailwind's `outline-<name>` utility reads the theme colour registered as
  // `--color-<name>`, which globals.css aliases straight through to the
  // theme.css token of the same base name (see --color-video-scrim-foreground
  // there) — so the utility's own name segment is the real token, `--`-prefixed.
  return matches.map((m) => `--${m[1]}`)
}

// ------------------------------------------------------------------ tests

describe.each(THEMES)('WCAG contrast — %s theme', (theme) => {
  it.each(TEXT_PAIRS)('%s on %s clears AA for normal text (4.5:1)', (fg, bg) => {
    const measured = ratio(theme, fg, bg)
    expect(measured, `${fg} on ${bg} is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
  })

  it.each(SURFACES)('the focus indicator clears 3:1 against %s', (surface) => {
    const measured = ratio(theme, focusIndicatorToken(), surface)
    expect(
      measured,
      `${focusIndicatorToken()} on ${surface} is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })

  it.each(SURFACES)('--input-border clears 3:1 against %s', (surface) => {
    const measured = ratio(theme, '--input-border', surface)
    expect(
      measured,
      `--input-border on ${surface} is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })

  it.each(SURFACE_SAFE_PAIRS)('%s clears AA for normal text on %s', (token, surface) => {
    const measured = ratio(theme, token, surface)
    expect(measured, `${token} on ${surface} is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      4.5,
    )
  })

  it('keeps --input aliased to --input-border', () => {
    // shadcn components style control borders with `border-input`. The alias
    // is what gives them the 3:1 boundary asserted above for free. Reverting
    // it to --border (1.27:1 on white) silently un-does that everywhere at
    // once, and no other assertion in this file notices.
    const raw = theme === 'dark' ? darkTokens['--input'] : rootTokens['--input']
    expect(raw, '--input must alias --input-border').toBe('var(--input-border)')
  })

  it('treats --ring as decoration only, never as the indicator itself', () => {
    // --ring is translucent by design: it is the glow painted outside the
    // opaque outline, not the thing that has to clear 3:1. Composited it is
    // ~1.31:1 on white and ~2.37:1 on the dark surfaces, so if it ever
    // becomes the outline colour the check above starts failing — which is
    // the point. This assertion pins the split so the two cannot be
    // conflated again.
    expect(parseColor(tokenValue(theme, '--ring'))[3]).toBeLessThan(1)
    expect(focusIndicatorToken()).not.toBe('--ring')
  })
})

/**
 * `video-stage.tsx` paints its own opaque `--video-scrim` transport bar,
 * a surface the page-level `:focus-visible` check above never measures
 * against — `SURFACES` is `--background`/`--card`/`--muted`, the app's
 * ordinary page surfaces, not a component's own chrome. The component
 * scopes its own `focus-visible:outline-*` override there instead of
 * relying on the page-level indicator, and this section holds that
 * override to the same 3:1 floor, bound to the override's actual source
 * rather than a hardcoded token name.
 */
describe('the video stage scopes one consistent focus outline', () => {
  it('applies the same override colour to every control it scopes', () => {
    const tokens = videoStageFocusOutlineTokens()
    expect(
      new Set(tokens).size,
      `expected every scoped focus-visible override in video-stage.tsx to agree; found: ${tokens.join(', ')}`,
    ).toBe(1)
  })
})

describe.each(THEMES)('WCAG contrast — video stage scoped focus ring — %s theme', (theme) => {
  it('clears 3:1 against --video-scrim', () => {
    const [token] = videoStageFocusOutlineTokens()
    const measured = ratio(theme, token, '--video-scrim')
    expect(
      measured,
      `${token} (video-stage.tsx's scoped focus outline) on --video-scrim is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })
})

/**
 * The seek rail is `role="slider"` — a non-text UI component under WCAG
 * 1.4.11, which needs 3:1 for the visual information that identifies the
 * control and its state, not the 4.5:1 `TEXT_PAIRS`/`COMPOSITE_PAIRS` check
 * above for text. What identifies this slider is its filled portion
 * (`bg-olive`) and its thumb (`bg-accent-yellow`), both opaque tokens
 * against the opaque `--video-scrim` they sit on — `ratio()` measures both
 * directly, the same as `--input-border`'s own 3:1 checks above.
 *
 * The track itself (`bg-white/15`, the rail's own resting fill before either
 * the olive portion or the thumb are counted) is deliberately not asserted
 * here. Composited over `--video-scrim` and measured against that same
 * `--video-scrim` backdrop, using this file's own arithmetic, it is 1.60:1
 * in the light theme and 1.57:1 in dark — far under 3:1. It is left
 * unaudited on purpose rather than
 * fixed or silently ignored: the track alone does not identify the control
 * or its state, since the olive fill and the thumb both already do and both
 * clear 3:1 comfortably (5.31:1 / 4.21:1 and 8.57:1 / 6.80:1). The track's
 * own low figure is recorded in `docs/notes/course-journey.md` as a decision
 * on record, not an oversight, for whoever next runs an accessibility sweep
 * over this screen — an automated scan will not catch it either way, since
 * it is non-text.
 */
describe.each(THEMES)('WCAG contrast — video stage seek rail state — %s theme', (theme) => {
  it('the filled portion (--olive) clears 3:1 against --video-scrim', () => {
    const measured = ratio(theme, '--olive', '--video-scrim')
    expect(measured, `--olive on --video-scrim is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      3,
    )
  })

  it('the thumb (--accent-yellow) clears 3:1 against --video-scrim', () => {
    const measured = ratio(theme, '--accent-yellow', '--video-scrim')
    expect(
      measured,
      `--accent-yellow on --video-scrim is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })
})

/**
 * `grade-week.tsx`'s pass/fail badge — both `WeekVerdict`'s header circle
 * and `ItemVerdict`'s table-row one — fills a circle `--primary` or
 * `--destructive` and paints a check or cross glyph on it. The glyph itself
 * is `--primary-foreground`/`--destructive-foreground` on that fill, already
 * covered by the first two `TEXT_PAIRS` entries above; what this block
 * checks is the fill's own contrast against whatever sits behind it. That is
 * a WCAG 1.4.11 non-text case, not 1.4.3 text — the circle is a UI
 * indicator, not a glyph carrying text of its own — so it needs 3:1, not
 * 4.5:1, against `--muted` and `--border`, the week container's own closed
 * and open backgrounds. Both tokens fail 4.5:1 as text there (see the
 * `WeekVerdict` doc comment in `grade-week.tsx`, which is why the badge's
 * word is `--foreground` instead) but both clear 3:1 comfortably as a fill.
 */
describe.each(THEMES)('WCAG contrast — grade week verdict badge — %s theme', (theme) => {
  it('the pass fill (--primary) clears 3:1 against the week container closed (--muted)', () => {
    const measured = ratio(theme, '--primary', '--muted')
    expect(measured, `--primary on --muted is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
  })

  it('the pass fill (--primary) clears 3:1 against the week container open (--border)', () => {
    const measured = ratio(theme, '--primary', '--border')
    expect(measured, `--primary on --border is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
  })

  it('the fail fill (--destructive) clears 3:1 against the week container closed (--muted)', () => {
    const measured = ratio(theme, '--destructive', '--muted')
    expect(measured, `--destructive on --muted is ${measured.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      3,
    )
  })

  it('the fail fill (--destructive) clears 3:1 against the week container open (--border)', () => {
    const measured = ratio(theme, '--destructive', '--border')
    expect(
      measured,
      `--destructive on --border is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })
})

/**
 * `NotificationRow`'s unread state carries a ring (`ring-primary/<alpha>`,
 * `ring-inset`) as its only colour-bearing indicator — WCAG 1.4.11 requires
 * 3:1 for the visual information that identifies a control's state, the same
 * requirement the seek rail's own filled portion and thumb clear above. At
 * the source design's own 40%, the ring fails that floor in both themes
 * (1.72:1 light, 2.50:1 dark, both against `--card`, the surface an inset
 * ring reveals on both sides of its own 1px line). Unlike the seek rail's
 * own track below, this shortfall is not accepted: the alpha painted is 75,
 * the lowest whole percent that clears 3:1 in both themes (3.01:1 light,
 * 5.54:1 dark) — a value derived from the floor this check enforces, not an
 * arbitrary pick. `paintedAlpha` reads the literal class out of `notification-row.tsx`'s
 * own source, the same way each `COMPOSITE_PAIRS` entry below binds itself
 * to whatever a component actually paints, so lowering the alpha back down
 * fails this suite instead of leaving it quietly wrong.
 *
 * `compositeRatio` is built for a *text* foreground sitting on a composited
 * surface; a translucent boundary measured against the very backdrop it
 * sits on is the same arithmetic once the foreground and the backdrop are
 * the same token, so this reuses it rather than duplicating it: passing
 * `--card` as both computes "the ring's own composited colour, contrasted
 * against the plain `--card` immediately either side of it."
 *
 * The wash (`bg-primary/6`, painted as a separate overlay `span` — see
 * `notification-row.tsx`'s own comment on why it cannot be a second,
 * `bg-card`-conflicting utility on the row itself) stays unaudited here, the
 * same way the seek rail's own track stays unaudited above: at 6% it
 * measures 1.08:1 light / 1.12:1 dark against `--card`, nowhere near 3:1.
 * It is left that way on purpose, not fixed or silently ignored — it is not
 * this state's sole indicator, the ring above already clears 3:1 on its
 * own, and `notification-row.test.tsx`'s own accessible-name test covers
 * the fact for anyone the paint doesn't reach at all. This is a decision on
 * record, the same standing the seek rail's own track figure has.
 */
describe.each(THEMES)('WCAG contrast — notification row unread ring — %s theme', (theme) => {
  it('the unread ring clears 3:1 against the card surface it is inset into', () => {
    const alpha = paintedAlpha(
      'src/components/olive/notifications/notification-row.tsx',
      'ring-primary',
    )
    const measured = compositeRatio(theme, '--card', '--primary', alpha, '--card')
    expect(
      measured,
      `ring-primary at ${alpha * 100}% on --card is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(3)
  })
})

describe.each(THEMES)('WCAG contrast — composited surfaces — %s theme', (theme) => {
  it.each(COMPOSITE_PAIRS)(
    '$name clears AA for normal text (4.5:1)',
    ({ foreground, surface, alpha, backdrop }) => {
      const measured = compositeRatio(theme, foreground, surface, alpha, backdrop)
      expect(
        measured,
        `${foreground} on ${surface}/${alpha * 100} over ${backdrop} is ${measured.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(4.5)
    },
  )
})

describe('the contrast arithmetic itself', () => {
  it('matches the WCAG reference extremes', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
    expect(contrastRatio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5)
  })

  it('composites a translucent colour over its background before measuring', () => {
    // 50% black over white is #808080-ish; measured against white that is a
    // real ratio, not the 21:1 the raw black would have reported.
    expect(contrastRatio(composite([0, 0, 0, 0.5], [255, 255, 255]), [255, 255, 255])).toBeCloseTo(
      3.95,
      2,
    )
  })

  it('refuses to guess when a background is translucent', () => {
    expect(() => ratio('root', '--foreground', '--ring')).toThrow(/translucent/)
  })

  it('rejects a colour notation it cannot measure', () => {
    expect(() => parseColor('color-mix(in srgb, red, blue)')).toThrow(/unsupported/)
  })

  it('composites a surface at an explicit alpha over a named backdrop before measuring', () => {
    // --muted at 50% over --card in the light theme is rgb(251,252,253) —
    // this is the same arithmetic table.tsx's TableFooter (bg-muted/50)
    // relies on, pinned to a known numeric answer rather than only to
    // whatever theme.css currently contains.
    const measured = compositeRatio('root', '--card-foreground', '--muted', 0.5, '--card')
    expect(measured).toBeCloseTo(16.41, 1)
  })

  it('refuses a backdrop that is itself translucent', () => {
    expect(() => compositeRatio('root', '--foreground', '--muted', 0.5, '--ring')).toThrow(
      /translucent/,
    )
  })

  it('refuses a surface that already carries its own alpha', () => {
    // --ring is declared as rgba(...) in theme.css — it is not a plain
    // opaque token an alpha utility can be layered on top of, so passing it
    // as `surface` is a misuse of the helper, not a real composite.
    expect(() => compositeRatio('root', '--foreground', '--ring', 0.5, '--card')).toThrow(
      /already carries its own alpha/,
    )
  })

  it('paintedAlpha fails loudly, not silently, when the utility it looks for is gone', () => {
    // If a component drops the opacity utility a COMPOSITE_PAIRS entry reads
    // its alpha from, that entry must not fall back to some default and pass
    // by construction — it has to fail with a message that says what went
    // missing and where, the same standard focusIndicatorToken() already
    // holds itself to.
    expect(() =>
      paintedAlpha('src/components/ui/dropdown-menu.tsx', 'bg-nonexistent-utility'),
    ).toThrow(
      /src\/components\/ui\/dropdown-menu\.tsx no longer uses bg-nonexistent-utility with an opacity suffix/,
    )
  })
})

describe('forced-colors', () => {
  it('keeps an outline fallback for the focus indicator', () => {
    // box-shadow is not painted in forced-colors mode. Without this block the
    // base rule's glow disappears and the outline is the only thing left, so
    // it has to be restated in a system colour. Without this assertion,
    // deleting the block would still leave the rest of this suite passing.
    const fallback = globalsCss.match(
      /@media\s*\(\s*forced-colors:\s*active\s*\)\s*\{\s*:focus-visible\s*\{([^}]*)\}/,
    )
    expect(fallback, 'globals.css has no forced-colors fallback for :focus-visible').not.toBeNull()
    expect(fallback![1], 'the forced-colors fallback declares no outline').toMatch(
      /outline\s*:\s*(?!none\b)/,
    )
  })
})
