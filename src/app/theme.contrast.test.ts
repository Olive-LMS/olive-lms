import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Executes the WCAG contrast arithmetic the token layer is designed around.
 *
 * The ratios justifying `theme.css` existed only as prose — in ADR 0002 and
 * in review notes — so nothing failed when a pair drifted. The e2e axe scan
 * does not close that gap either: axe's `color-contrast` rule evaluates
 * *text* only, so focus indicators and control boundaries (WCAG 1.4.11
 * non-text contrast, 3:1) pass straight through it no matter what colour
 * they are. Those are checked here instead.
 */

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8')

/** Comments carry example values and old hexes; none of them are live CSS. */
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const themeCss = stripComments(read('src/app/theme.css'))
const globalsCss = stripComments(read('src/app/globals.css'))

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
]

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
const SURFACE_SAFE_TEXT = ['--muted-foreground-subtle', '--primary-strong'] as const

const SURFACE_SAFE_PAIRS = SURFACE_SAFE_TEXT.flatMap((token) =>
  SURFACES.map((surface) => [token, surface] as const),
)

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
    expect(
      measured,
      `${token} on ${surface} is ${measured.toFixed(2)}:1`,
    ).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps --input aliased to --input-border', () => {
    // shadcn components style control borders with `border-input`. The alias
    // is what gives them the 3:1 boundary asserted above for free. Reverting
    // it to --border (1.20:1 on white) silently un-does that everywhere at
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
})

describe('forced-colors', () => {
  it('keeps an outline fallback for the focus indicator', () => {
    // box-shadow is not painted in forced-colors mode. Without this block the
    // base rule's glow disappears and the outline is the only thing left, so
    // it has to be restated in a system colour. Deleting the block used to
    // pass this suite 40/40.
    const fallback = globalsCss.match(
      /@media\s*\(\s*forced-colors:\s*active\s*\)\s*\{\s*:focus-visible\s*\{([^}]*)\}/,
    )
    expect(fallback, 'globals.css has no forced-colors fallback for :focus-visible').not.toBeNull()
    expect(fallback![1], 'the forced-colors fallback declares no outline').toMatch(
      /outline\s*:\s*(?!none\b)/,
    )
  })
})
