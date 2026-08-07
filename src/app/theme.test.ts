import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const css = readFileSync(resolve(process.cwd(), 'src/app/theme.css'), 'utf8')
const globals = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8')

/** Read a custom property's value out of a given selector block. */
function token(selector: string, name: string): string | undefined {
  const block = css.split(selector)[1]?.split('}')[0] ?? ''
  return block.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim()
}

describe('Olive design tokens', () => {
  it('pins the brand palette to the handoff values', () => {
    expect(token(':root {', '--olive')).toBe('#51B688')
    expect(token(':root {', '--olive-dark')).toBe('#178654')
    expect(token(':root {', '--olive-mint')).toBe('#8EDAB7')
    expect(token(':root {', '--olive-pale')).toBe('#E6F5EE')
  })

  it('maps shadcn semantic names onto Olive values', () => {
    expect(token(':root {', '--primary')).toBe('#178654')
    expect(token(':root {', '--background')).toBe('#FFFFFF')
    expect(token(':root {', '--foreground')).toBe('#1C1C28')
    expect(token(':root {', '--muted')).toBe('#F6F8FA')
    expect(token(':root {', '--border')).toBe('#E4E4EB')
    expect(token(':root {', '--accent-foreground')).toBe('#0F6B42')
    expect(token(':root {', '--destructive')).toBe('#D32F2F')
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

  it('keeps the raw brand green available for non-text surfaces', () => {
    expect(token(':root {', '--olive')).toBe('#51B688')
    expect(token(':root {', '--primary')).not.toBe(token(':root {', '--olive'))
  })

  it('keeps the radius ladder monotonic by deriving it all from --radius', () => {
    // Remapping --radius-lg alone left Tailwind's defaults either side of
    // it, so rounded-xl (12px) came out smaller than rounded-lg (20px) and
    // a shadcn Dialog or Input added later would render tighter than a
    // Card. Every step is now an offset from --radius, in order.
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

  it('separates text-bearing tokens from their raw decorative counterparts', () => {
    // Raw handoff values fail AA behind text; the semantic tokens are safe.
    expect(token(':root {', '--accent-red')).toBe('#E73D3E')
    expect(token(':root {', '--destructive')).toBe('#D32F2F')
    expect(token(':root {', '--secondary-foreground')).toBe('#1C1C28')
  })
})
