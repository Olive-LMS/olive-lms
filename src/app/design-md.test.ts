// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { lint } from '@google/design.md/linter'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')
const css = read('src/app/theme.css').replace(/\/\*[\s\S]*?\*\//g, '')
const globals = read('src/app/globals.css')

/** The custom properties one selector sets, by name. */
function block(selector: string): Record<string, string> {
  const body = css.split(`${selector} {`)[1]!.split('\n}')[0]!
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  )
}
const root = block(':root')
const dark = block('.dark')

/** What a token comes to in a theme, once any token it points at is followed. */
function value(name: string, theme: Record<string, string>): string {
  const own = theme[name] ?? root[name]!
  const other = /^var\(--([\w-]+)\)$/.exec(own)?.[1]
  return other ? value(other, theme) : own
}

// Told where the file is, so the files it points at are looked for.
const report = lint(read('DESIGN.md'), { baseDir: process.cwd() })
const { colors, rounded, spacing, typography } = report.designSystem
const written = Object.fromEntries([...colors].map(([name, color]) => [name, color.hex]))
const pixels = (tokens: typeof rounded, name: string) => {
  const token = tokens.get(name)
  return typeof token === 'object' ? token.value : token
}

describe('DESIGN.md', () => {
  it('lists every colour a class can name, with the value it has in each theme', () => {
    const usable = [...globals.matchAll(/--color-([\w-]+): var\(--\1\)/g)].map((m) => m[1]!)
    expect(usable.length).toBeGreaterThan(40)
    const expected = lint(
      `---\nname: theme.css\ncolors:\n${usable
        .flatMap((name) =>
          name in dark
            ? [
                [`light-${name}`, value(name, root)],
                [`dark-${name}`, value(name, dark)],
              ]
            : [[name, value(name, root)]],
        )
        .map(([name, color]) => `  ${name}: '${color}'\n`)
        .join('')}---\n`,
    ).designSystem.colors
    expect(
      Object.fromEntries(
        Object.entries(written).map(([name, hex]) => [name.replace(/^(light|dark)\./, '$1-'), hex]),
      ),
    ).toEqual(Object.fromEntries([...expected].map(([name, color]) => [name, color.hex])))
  })

  it('has the corners, layout and reading size the styles have', () => {
    const base = parseFloat(root.radius!) * 16
    for (const [, name, sign, by] of globals.matchAll(
      /--radius-(\w+): calc\(var\(--radius\) ([+-]) (\d+)px\)/g,
    )) {
      expect(pixels(rounded, name!), name).toBe(base + Number(`${sign}${by}`))
    }
    expect(pixels(rounded, 'lg')).toBe(base)
    expect(pixels(spacing, 'sidebar')).toBe(parseFloat(root['sidebar-w']!))
    expect(pixels(spacing, 'header')).toBe(parseFloat(root['header-h']!))
    const reading = /\.rich-text \{\s*font-size: (\d+)px/.exec(globals)![1]
    expect(typography.get('reading')?.fontSize?.value).toBe(Number(reading))
  })

  it('follows the format, with nothing broken, out of order or too faint to read', () => {
    // A token no component on the page uses is still one a class can name.
    const findings = report.findings.filter(
      ({ severity, rule }) => severity !== 'info' && rule !== 'orphaned-tokens',
    )
    expect(findings).toEqual([])
  })
})
