import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Guards the upstream shadcn `data-slot` convention across every primitive
 * in this directory, in one pass, by reading source rather than rendering:
 * every primitive here is a thin wrapper — a plain element or a Radix
 * `Primitive.Root` — so a `data-slot="…"` string literal in its own
 * declaration is a reliable proxy for the DOM carrying it, without the cost
 * or fragility of mounting fourteen components (several need a Radix
 * provider, a portal target, or specific props just to render). A
 * `data-slot` has been dropped from a component's declaration twice already:
 * nothing else renders or asserts on the attribute, so removing it produces
 * no visible or behavioural symptom on its own. This guard exists to catch
 * that class of regression at the source instead.
 *
 * The check is stricter than "a data-slot exists somewhere nearby": every
 * exported component here already follows one convention (confirmed by
 * reading all fourteen) — its `data-slot` value is its own name in
 * kebab-case, e.g. `AvatarFallback` carries `data-slot="avatar-fallback"`.
 * An earlier version of this test only checked whether *any* `data-slot=`
 * appeared within a component's declaration, and that passed even after
 * `data-slot="switch"` was deleted from `Switch`'s root — the sibling
 * `data-slot="switch-thumb"` on its nested, unexported `Thumb` element was
 * enough to satisfy it. Deriving the exact expected value and matching it
 * with its closing quote (`data-slot="switch"`, not just `data-slot="switch`)
 * closes that hole: a nested child's differently-named slot can no longer
 * stand in for the component's own.
 *
 * One component is deliberately exempt: `Toaster` in `sonner.tsx` wraps
 * `sonner`'s own `Toaster`, whose `ToasterProps` type destructures a closed,
 * explicit set of props with no rest-spread onto its root element — an extra
 * prop passed in is silently dropped at render, never reaching the DOM. A
 * `data-slot` there would be worse than absent: a selector written against
 * it would compile and then never match anything. Upstream shadcn's own
 * `sonner.tsx` registry carries no `data-slot` for the same reason. Every
 * other exported component in this directory renders a plain HTML element or
 * a Radix `Primitive`, both of which forward arbitrary props onto their DOM
 * node, so `data-slot` on those is real, not decorative.
 */

const UI_DIR = resolve(process.cwd(), 'src/components/ui')

const THIRD_PARTY_ROOT_EXCEPTIONS = new Set(['Toaster'])

function componentFiles(): string[] {
  return readdirSync(UI_DIR).filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
}

/**
 * The file's public API, gathered from both export styles in use — one is
 * not a substitute for the other. Every primitive here today ends with a
 * trailing `export { A, B, C }` block, because each was hand-adapted from
 * shadcn's CLI output, which favours that style; a first version of this
 * scanner only looked there. But inline `export const X = …` / `export
 * function X(…)` is the more common React idiom generally, and a
 * contributor reaching for it was invisible to the first version of this
 * scanner. A scratch `FakeWidget` component, inline-exported and missing
 * `data-slot` entirely, proved it: the scanner discovered nothing wrong
 * because it discovered nothing at all. Both lists are computed independently and
 * unioned, restricted to identifiers starting with a capital letter, which
 * excludes helper values re-exported alongside components —
 * `buttonVariants`, `avatarVariants`, the re-exported `toast` function —
 * none of which render a slot-bearing JSX element of their own.
 */
function exportedComponentNames(source: string): string[] {
  const blockNames = [...source.matchAll(/export\s*{([^}]*)}/g)].flatMap((m) =>
    m[1]
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean),
  )
  const inlineNames = [
    ...source.matchAll(/^export\s+(?:const|function)\s+([A-Za-z_$][\w$]*)/gm),
  ].map((m) => m[1])
  return [...new Set([...blockNames, ...inlineNames])].filter((n) => /^[A-Z]/.test(n))
}

/**
 * Every top-level `const Name = …` / `function Name(…)` declaration, in
 * source order, with the span of text it owns — from its own declaration up
 * to whichever comes next (or end of file). None of these declarations
 * nest, so bounding each by its neighbour is exact, not approximate.
 */
function topLevelDeclarations(
  source: string,
): Array<{ name: string; start: number; end: number }> {
  const pattern = /^(?:export\s+)?(?:const|function)\s+([A-Za-z_$][\w$]*)/gm
  const starts: Array<{ name: string; start: number }> = []
  for (const match of source.matchAll(pattern)) {
    starts.push({ name: match[1], start: match.index })
  }
  return starts.map((decl, i) => ({
    ...decl,
    end: i + 1 < starts.length ? starts[i + 1].start : source.length,
  }))
}

/** `AvatarFallback` -> `avatar-fallback`; `Tabs` -> `tabs`. */
function expectedSlot(componentName: string): string {
  return componentName
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase()
}

describe('data-slot convention', () => {
  /**
   * Every file scanned here is expected to export at least one component —
   * that is the whole reason it lives in this directory. A file from which
   * `exportedComponentNames` discovers nothing is indistinguishable, to the
   * test above, from a file that was scanned and found clean: both
   * contribute zero entries to `missing`. That is exactly the failure mode a
   * component the scanner can't see produces — adding one and watching the
   * suite stay green demonstrated it — so a file contributing zero
   * discovered exports fails loudly here rather
   * than passing the other test by vacuum. If a genuinely component-less
   * file (types only, a shared helper) is ever added to this directory, it
   * needs a named exemption here, the same way `THIRD_PARTY_ROOT_EXCEPTIONS`
   * exempts `Toaster` above — not a silent pass.
   */
  it('discovers at least one exported component in every file', () => {
    const silent: string[] = []

    for (const file of componentFiles()) {
      const source = readFileSync(resolve(UI_DIR, file), 'utf8')
      if (exportedComponentNames(source).length === 0) {
        silent.push(file)
      }
    }

    expect(
      silent,
      `no exported component discovered — export style unrecognised or file empty:\n${silent.join('\n')}`,
    ).toEqual([])
  })

  it('every exported ui component carries its own data-slot attribute', () => {
    const missing: string[] = []

    for (const file of componentFiles()) {
      const source = readFileSync(resolve(UI_DIR, file), 'utf8')
      const declarations = topLevelDeclarations(source)

      for (const name of exportedComponentNames(source)) {
        if (THIRD_PARTY_ROOT_EXCEPTIONS.has(name)) continue

        const declaration = declarations.find((d) => d.name === name)
        const span = declaration ? source.slice(declaration.start, declaration.end) : source
        const attribute = `data-slot="${expectedSlot(name)}"`

        if (!span.includes(attribute)) {
          missing.push(`${file}: ${name} (expected ${attribute})`)
        }
      }
    }

    expect(missing, `components missing their own data-slot:\n${missing.join('\n')}`).toEqual([])
  })
})
