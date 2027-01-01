// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { is } from 'drizzle-orm'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import ts from 'typescript'
import { beforeAll, describe, expect, it } from 'vitest'
import { listOf, loadArchitecture, type ArchitectureModel } from './load'
import { renderWikiPage, WIKI_PAGE } from './wiki-page'

/**
 * The map is only worth reading if it is the code. Everything the model says
 * about files, imports, tables and foreign keys is worked out again here from
 * the source, and the two have to be equal, in both directions.
 */

const isDirectory = (file: string) => existsSync(file) && statSync(file).isDirectory()

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = `${directory}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(file)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [file] : []
  })
}

const FILES = sourceFiles('src').filter((file) => !file.startsWith('src/test/'))

/** Works each answer out once. Reading and parsing the source is most of what these checks cost. */
function remembered<T>(work: (key: string) => T): (key: string) => T {
  const known = new Map<string, T>()
  return (key) => {
    if (!known.has(key)) known.set(key, work(key))
    return known.get(key)!
  }
}

const sourceOf = remembered((file) =>
  ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest),
)

/** The file or package each import in a file reaches when it runs. Types vanish, so they do not count. */
function importsOf(file: string): string[] {
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !erased(node.importClause)) add(node.moduleSpecifier)
    if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier) {
      add(node.moduleSpecifier)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node.arguments[0])
    }
    ts.forEachChild(node, visit)
  }
  const add = (specifier: ts.Expression) => {
    if (!ts.isStringLiteralLike(specifier)) {
      throw new Error(`${file} imports a name built at run time, which nothing can follow`)
    }
    found.push(resolveImport(file, specifier.text))
  }
  visit(sourceOf(file))
  return found
}

function erased(clause: ts.ImportClause | undefined): boolean {
  if (!clause) return false
  if (clause.isTypeOnly) return true
  const names = clause.namedBindings
  return (
    !clause.name &&
    names !== undefined &&
    ts.isNamedImports(names) &&
    names.elements.length > 0 &&
    names.elements.every((name) => name.isTypeOnly)
  )
}

function resolveImport(from: string, specifier: string): string {
  const local = specifier.startsWith('@/')
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith('.')
      ? path.posix.join(path.posix.dirname(from), specifier)
      : null
  if (local === null) {
    return specifier
      .split('/')
      .slice(0, specifier.startsWith('@') ? 2 : 1)
      .join('/')
  }
  const candidates = [local, `${local}.ts`, `${local}.tsx`, `${local}/index.ts`]
  const file = candidates.find((candidate) => existsSync(candidate) && !isDirectory(candidate))
  if (!file) throw new Error(`${from} imports ${specifier}, which is not a file`)
  return file
}

/** Names a file exports, which is what a flow may say one part calls on another. */
function exportsOf(file: string): string[] {
  const source = sourceOf(file)
  return source.statements.flatMap((statement) => {
    const exported =
      ts.canHaveModifiers(statement) &&
      ts.getModifiers(statement)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    if (!exported) return []
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.map((d) => d.name.getText(source))
    }
    return ts.isFunctionDeclaration(statement) && statement.name ? [statement.name.text] : []
  })
}

let model: ArchitectureModel
/** Part id → the paths it names. */
let paths: Map<string, string[]>
/** Package name → the outside service it reaches. */
let services: Map<string, string>

const tagsOf = (id: string): readonly string[] => model.element(id).tags

/**
 * The part a file belongs to. A directory with other parts inside it speaks only
 * for its own files, so a new directory there belongs to nothing until the map
 * says what it is.
 */
const partOf = remembered((file): string | null => {
  const all = [...paths.values()].flat()
  let best: { id: string; length: number } | null = null
  for (const [id, own] of paths) {
    for (const claimed of own) {
      const shared = all.some((other) => other.startsWith(`${claimed}/`))
      const owns =
        claimed === file ||
        (shared ? path.posix.dirname(file) === claimed : file.startsWith(`${claimed}/`))
      if (owns && claimed.length > (best?.length ?? 0)) best = { id, length: claimed.length }
    }
  }
  return best?.id ?? null
})

const filesOf = remembered((id) => FILES.filter((file) => partOf(file) === id))

const inside = (a: string, b: string) => a.startsWith(`${b}.`) || b.startsWith(`${a}.`)

function arrows(kind: 'uses' | 'references'): string[] {
  return [...model.relationships()]
    .filter((relationship) => relationship.kind === kind)
    .map((relationship) => `${relationship.source.id} -> ${relationship.target.id}`)
    .sort()
}

beforeAll(async () => {
  model = await loadArchitecture()
  paths = new Map()
  services = new Map()
  for (const element of model.elements()) {
    const own = listOf(element.getMetadata('path'))
    if (own.length > 0) paths.set(element.id, own)
    for (const name of listOf(element.getMetadata('package'))) services.set(name, element.id)
  }
  // Here, under the time a hook is given, so that no one check pays for parsing the lot.
  FILES.forEach(sourceOf)
})

describe('the parts', () => {
  it('names only files and directories that exist', () => {
    const named = [...model.elements()].flatMap((element) => [
      ...listOf(element.getMetadata('path')),
      ...listOf(element.getMetadata('schema')),
    ])
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((name) => !existsSync(name))).toEqual([])
  })

  it('covers every source file', () => {
    expect(FILES.length).toBeGreaterThan(0)
    expect(FILES.filter((file) => partOf(file) === null)).toEqual([])
  })

  it('links only to documents that exist', () => {
    const links = [...model.elements()].flatMap((element) => element.links)
    expect(links.length).toBeGreaterThan(0)
    const missing = links.filter((link) => {
      if (/^https?:/.test(link.url)) return false
      return !link.relative || !existsSync(fileURLToPath(link.relative))
    })
    expect(missing).toEqual([])
  })
})

describe('the arrows between parts', () => {
  it('are the imports in the code', () => {
    const imports = new Map<string, string>()
    for (const file of FILES) {
      const from = partOf(file)
      for (const target of importsOf(file)) {
        const to = target.startsWith('src/') ? partOf(target) : services.get(target)
        if (!from || !to || from === to || inside(from, to)) continue
        if (tagsOf(to).includes('shared')) continue
        imports.set(`${from} -> ${to}`, `${file} imports ${target}`)
      }
    }
    const drawn = arrows('uses')
    expect(drawn.length).toBeGreaterThan(0)

    const undrawn = [...imports].filter(([arrow]) => !drawn.includes(arrow))
    expect(
      undrawn.map(([arrow, why]) => `${arrow}, because ${why}`),
      'A new arrow is a design decision. Draw it in docs/architecture/model.c4, or import less.',
    ).toEqual([])
    expect(
      drawn.filter((arrow) => !imports.has(arrow)),
      'Nothing in the code makes these arrows true any more.',
    ).toEqual([])
  })

  it('never point at a shared part, since nearly everything uses those', () => {
    const shared = [...model.relationships()].filter((r) => r.target.tags.includes('shared'))
    expect(shared.map((r) => r.id)).toEqual([])
  })
})

describe('the parts nobody uses yet', () => {
  it('have an interface and nothing behind it when declared', () => {
    const types = 'src/server/adapters/types.ts'
    const declared = [...model.elements()].filter((e) => e.tags.includes('declared'))
    expect(declared.length).toBeGreaterThan(0)
    for (const element of declared) {
      const name = String(element.getMetadata('interface'))
      expect(readFileSync(types, 'utf8'), `${element.id} has no interface`).toContain(
        `export interface ${name} `,
      )
      const named = new RegExp(`\\b${name}\\b`)
      const elsewhere = FILES.filter((f) => f !== types && named.test(readFileSync(f, 'utf8')))
      expect(elsewhere, `${element.id} is in use, so it is not only declared`).toEqual([])
    }
  })

  it('are reached only by shared code when unused', () => {
    const unused = [...model.elements()].filter((e) => e.tags.includes('unused'))
    const users = unused.flatMap((element) =>
      [...element.incoming()]
        .filter((r) => !r.source.tags.includes('shared') && !r.source.tags.includes('unused'))
        .map((r) => `${r.source.id} uses ${element.id}`),
    )
    expect(users).toEqual([])
  })
})

describe('the tables', () => {
  /** Table name → the area of the map it is in, by which schema file defines it. */
  const areas = new Map<string, string>()
  const tables: PgTable[] = []

  beforeAll(async () => {
    for (const element of model.elements()) {
      const schema = element.getMetadata('schema')
      if (schema === undefined) continue
      const defined: Record<string, unknown> = await import(path.resolve(String(schema)))
      for (const value of Object.values(defined)) {
        if (!is(value, PgTable)) continue
        tables.push(value)
        areas.set(getTableConfig(value).name, element.id)
      }
    }
  })

  it('are all on the map, in the area that defines them', async () => {
    const schema: Record<string, unknown> = await import('@/db/schema')
    const everyTable = Object.values(schema).filter((value) => is(value, PgTable))
    const names = everyTable.map((table) => getTableConfig(table as PgTable).name)
    expect([...areas.keys()].sort()).toEqual(names.sort())

    for (const area of new Set(areas.values())) {
      const listed = model.element(area).description.text?.split(/,\s*/) ?? []
      const defined = [...areas].filter(([, owner]) => owner === area).map(([name]) => name)
      expect(listed.sort(), `${area} lists the wrong tables`).toEqual(defined.sort())
    }
  })

  it('point at each other as the foreign keys do', () => {
    const references = new Set<string>()
    for (const table of tables) {
      const { name, foreignKeys } = getTableConfig(table)
      for (const key of foreignKeys) {
        const from = areas.get(name)
        const target = getTableConfig(key.reference().foreignTable).name
        const to = areas.get(target)
        // Nearly every table belongs to an institution, which the map says in words.
        if (from !== to && target !== 'organizations') references.add(`${from} -> ${to}`)
      }
    }
    expect(references.size).toBeGreaterThan(0)
    expect(arrows('references')).toEqual([...references].sort())
  })
})

describe('the flows', () => {
  it('take only steps the map has an arrow for, and call only functions that exist', () => {
    const problems: string[] = []
    let calls = 0
    for (const view of model.views()) {
      if (view.$view._type !== 'dynamic') continue
      for (const step of view.$view.edges) {
        const from = paths.get(step.source)
        const to = paths.get(step.target)
        const name = `${view.id}: ${step.source} -> ${step.target}`
        if (from && to && step.dir !== 'back' && step.relations.length === 0) {
          problems.push(`${name} has no arrow`)
        }
        if (!step.technology) continue
        calls += 1
        if (!filesOf(step.target).some((file) => exportsOf(file).includes(step.technology!))) {
          problems.push(`${name} calls ${step.technology}, which is not exported there`)
        }
        const mentions = new RegExp(`\\b${step.technology}\\b`)
        if (from && !filesOf(step.source).some((f) => mentions.test(sourceOf(f).text))) {
          problems.push(`${name} calls ${step.technology}, which nothing there mentions`)
        }
      }
    }
    expect(calls).toBeGreaterThan(0)
    expect(problems).toEqual([])
  })
})

describe('the wiki page', () => {
  it('is the one this model draws', async () => {
    expect(readFileSync(WIKI_PAGE, 'utf8'), 'Run `pnpm map:wiki`').toBe(await renderWikiPage(model))
  })
})
