import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const css = readFileSync(resolve(process.cwd(), 'src/app/theme.css'), 'utf8')
const globals = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8')

/**
 * Read a custom property's value out of a given selector block, lowercased
 * so a hex literal compares equal regardless of the case it's written in —
 * `#51B688` and `#51b688` are the same colour, and Prettier's own CSS
 * formatter normalizes to lowercase, which this file's assertions should
 * not need to track.
 */
function token(selector: string, name: string): string | undefined {
  const block = css.split(selector)[1]?.split('}')[0] ?? ''
  return block
    .match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]
    ?.trim()
    .toLowerCase()
}

/** Every property declared in a given selector block, in source order. */
function tokenNames(selector: string): string[] {
  const block = css.split(selector)[1]?.split('}')[0] ?? ''
  return [...block.matchAll(/(--[a-z0-9-]+):/g)].map((m) => m[1]!)
}

/** Every component source file under `src/`, tests excluded — they paint nothing. */
function componentSources(dir = resolve(process.cwd(), 'src')): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return componentSources(path)
    return entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [path] : []
  })
}

describe('Olive design tokens', () => {
  it('pins the brand palette to the handoff values', () => {
    expect(token(':root {', '--olive')).toBe('#51b688')
    expect(token(':root {', '--olive-dark')).toBe('#178654')
    expect(token(':root {', '--olive-mint')).toBe('#8edab7')
    expect(token(':root {', '--olive-pale')).toBe('#e6f5ee')
  })

  it('maps shadcn semantic names onto Olive values', () => {
    expect(token(':root {', '--primary')).toBe('#178654')
    expect(token(':root {', '--background')).toBe('#ffffff')
    expect(token(':root {', '--foreground')).toBe('#1c1c28')
    expect(token(':root {', '--muted')).toBe('#f6f8fa')
    expect(token(':root {', '--border')).toBe('#e4e4eb')
    expect(token(':root {', '--accent-foreground')).toBe('#0f6b42')
    expect(token(':root {', '--destructive')).toBe('#d32f2f')
  })

  it('carries the handoff layout constants', () => {
    expect(token(':root {', '--sidebar-w')).toBe('88px')
    expect(token(':root {', '--header-h')).toBe('64px')
    expect(token(':root {', '--radius')).toBe('1.25rem')
  })

  it('defines a dark variant for every semantic colour', () => {
    for (const name of [
      '--background',
      '--foreground',
      '--primary',
      '--muted',
      '--muted-foreground',
      '--border',
      '--card',
    ]) {
      expect(token('.dark {', name), `${name} missing from .dark`).toBeDefined()
    }
  })

  it('lightens the primary in dark mode so it stays legible', () => {
    expect(token('.dark {', '--primary')).not.toBe(token(':root {', '--primary'))
  })

  it('tells the browser which theme to draw its own controls in', () => {
    expect(globals).toMatch(/\.dark \{\s*color-scheme: dark;/)
  })

  it('keeps the raw brand green available for non-text surfaces', () => {
    expect(token(':root {', '--olive')).toBe('#51b688')
    expect(token(':root {', '--primary')).not.toBe(token(':root {', '--olive'))
  })

  it('keeps the radius ladder monotonic by deriving it all from --radius', () => {
    // Remapping only --radius-lg would leave Tailwind's defaults on either
    // side of it: rounded-xl (12px) would come out smaller than rounded-lg
    // (20px), and a shadcn Dialog or Input added later would render tighter
    // than a Card. Every step is an offset from --radius, in order, to keep
    // the ladder monotonic.
    const base = 20 // --radius: 1.25rem
    const offsets = new Map<string, number>()
    for (const [, step, sign, px] of globals.matchAll(
      /--radius-(xs|sm|md|lg|xl|2xl|3xl|4xl):\s*(?:var\(--radius\)|calc\(var\(--radius\)\s*([-+])\s*(\d+)px\))/g,
    )) {
      offsets.set(step, sign === undefined ? 0 : (sign === '-' ? -1 : 1) * Number(px))
    }

    const ladder = ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl']
    for (const step of ladder) {
      expect(offsets.get(step), `--radius-${step} is not derived from --radius`).toBeDefined()
    }
    const pixels = ladder.map((step) => base + (offsets.get(step) ?? 0))
    expect(pixels).toEqual([...pixels].sort((a, b) => a - b))
    expect(new Set(pixels).size, 'two steps of the radius ladder collide').toBe(pixels.length)
  })

  it('gives every shadow a dark value', () => {
    // A shadow is depth against a surface, and every surface in this app
    // moves between themes, so a shadow tuned for one and left undeclared in
    // the other paints the wrong thing on half the screens. A shadow written
    // as a literal in a component rather than as a token in theme.css would
    // be invisible to this check entirely — `--shadow-strip` avoids that by
    // living here as a named token instead. A shadow that genuinely should
    // not move needs naming as an exemption here, the same way `Toaster` is
    // named in the data-slot guard, rather than quietly omitting a `.dark`
    // line.
    const light = tokenNames(':root {').filter((name) => name.startsWith('--shadow-'))
    const dark = new Set(tokenNames('.dark {'))
    expect(light.length).toBeGreaterThan(0)
    for (const name of light) {
      expect(dark.has(name), `${name} has no .dark value`).toBe(true)
    }
  })

  it('lays nothing out by left and right, which stay behind when the page reads the other way', () => {
    const sides = [
      /\b(?:margin|padding|border|scroll-margin|scroll-padding)-(?:left|right)\b/g,
      /^\s*(?:left|right)\s*:/gm,
      /\b(?:text-align|float|clear)\s*:\s*(?:left|right)\b/g,
      /\bborder-(?:top|bottom)-(?:left|right)-radius\b/g,
    ]
    expect(sides.flatMap((side) => globals.match(side) ?? [])).toEqual([])
  })

  it('keeps every colour a component paints in theme.css, whatever utility carries it', () => {
    // A grep for `bg-[#`, `text-[#` and `border-[#` alone would catch a
    // defect like the video frame's background and gradient, written as
    // literals — but not one like the continue strip's drop shadow, an
    // `rgba()` inside `shadow-[…]`, which is neither a hex nor any of those
    // three prefixes. What both have in common is the shape, not the prefix
    // — a colour written inside a Tailwind arbitrary value — so that is what
    // is matched here, across every utility. Arbitrary values themselves stay
    // legal: `rounded-[14px]`, `bg-[image:var(--video-frame-wash)]` and
    // `shadow-[0_0_0_1px_var(--border)]` all resolve through a token or carry
    // no colour at all, and none of them is what this is looking for.
    const offenders: string[] = []
    for (const file of componentSources()) {
      const source = readFileSync(file, 'utf8')
      for (const [match] of source.matchAll(
        /[\w.-]+-\[[^\]]*(?:#[0-9a-fA-F]{3,8}|rgba?\()[^\]]*\]/g,
      )) {
        offenders.push(`${relative(process.cwd(), file)}: ${match}`)
      }
    }
    expect(offenders, 'a colour literal in a class belongs in theme.css as a token').toEqual([])
  })

  it('separates text-bearing tokens from their raw decorative counterparts', () => {
    // Raw handoff values fail AA behind text; the semantic tokens are safe.
    expect(token(':root {', '--accent-red')).toBe('#e73d3e')
    expect(token(':root {', '--destructive')).toBe('#d32f2f')
    expect(token(':root {', '--secondary-foreground')).toBe('#1c1c28')
  })
})
