import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { is, SQL } from 'drizzle-orm'
import ts from 'typescript'

/**
 * Finds every exported function through which a request can reach the
 * database, by reading the source.
 *
 * A function reaches it when it names a table, `getDb` or `Database` from
 * `src/db/`, or names anything else that does, in its own file or another.
 */

/** The code that answers a request. Everything else is drawing, or runs from a terminal. */
const SCANNED = (file: string) =>
  file.startsWith('src/server/') || /^src\/app\/(.*\/)?(page|layout|route)\.tsx?$/.test(file)

type Module = {
  /** What each top-level name refers to: names in this file, and names it imports. */
  names: Map<string, ts.Node>
  imports: Map<string, { file: string; name: string }>
  /** What it passes on, under the name it passes it on as. */
  passedOn: Map<string, { file: string; name: string }>
  exported: Set<string>
  isActionFile: boolean
}

const modules = new Map<string, Module>()

function read(file: string): Module {
  const known = modules.get(file)
  if (known) return known
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const parsed: Module = {
    names: new Map(),
    imports: new Map(),
    passedOn: new Map(),
    exported: new Set(),
    isActionFile: source.statements.some(
      (s) =>
        ts.isExpressionStatement(s) &&
        ts.isStringLiteral(s.expression) &&
        s.expression.text === 'use server',
    ),
  }
  modules.set(file, parsed)

  const declare = (name: string, node: ts.Node, statement: ts.Statement) => {
    const has = (kind: ts.SyntaxKind) =>
      ts.canHaveModifiers(statement) &&
      (ts.getModifiers(statement)?.some((m) => m.kind === kind) ?? false)
    const known = has(ts.SyntaxKind.DefaultKeyword) ? 'default' : name
    parsed.names.set(known, node)
    if (has(ts.SyntaxKind.ExportKeyword)) parsed.exported.add(known)
  }

  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement)) {
      const from = resolve(file, (statement.moduleSpecifier as ts.StringLiteral).text)
      const clause = statement.importClause
      if (!from || !clause) continue
      if (clause.name) parsed.imports.set(clause.name.text, { file: from, name: 'default' })
      const bindings = clause.namedBindings
      if (bindings && ts.isNamespaceImport(bindings)) {
        parsed.imports.set(bindings.name.text, { file: from, name: '*' })
      } else if (bindings) {
        for (const { name, propertyName } of bindings.elements) {
          parsed.imports.set(name.text, { file: from, name: (propertyName ?? name).text })
        }
      }
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const { moduleSpecifier, exportClause } = statement
      const from = moduleSpecifier
        ? resolve(file, (moduleSpecifier as ts.StringLiteral).text)
        : file
      if (!from) continue
      if (!exportClause || !ts.isNamedExports(exportClause)) {
        throw new Error(`${file} passes on everything in ${from}. Name what it passes on.`)
      }
      for (const { name, propertyName } of exportClause.elements) {
        parsed.passedOn.set(name.text, { file: from, name: (propertyName ?? name).text })
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        // A destructured declaration goes by each of the names it makes.
        const bind = (name: ts.BindingName): void => {
          if (ts.isIdentifier(name)) declare(name.text, declaration, statement)
          else name.elements.forEach((e) => ts.isBindingElement(e) && bind(e.name))
        }
        bind(declaration.name)
      }
    } else if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) {
      declare(statement.name?.text ?? 'default', statement, statement)
    }
  }
  return parsed
}

/** The file an import names, or null for a package or anything that is not code. */
function resolve(from: string, specifier: string): string | null {
  const base = specifier.startsWith('@/')
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith('.')
      ? path.posix.join(path.posix.dirname(from), specifier)
      : null
  if (base === null) return null
  const candidates = [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]
  return candidates.find((candidate) => existsSync(candidate)) ?? null
}

/** Every name a declaration uses, leaving out types, except for a connection's. */
function namesIn(node: ts.Node): Set<string> {
  const found = new Set<string>()
  const file = node.getSourceFile().fileName
  const visit = (at: ts.Node) => {
    if (
      ts.isCallExpression(at) &&
      at.expression.kind === ts.SyntaxKind.ImportKeyword &&
      resolve(file, at.arguments[0]!.getText().slice(1, -1))
    ) {
      throw new Error(`${file} imports its own code as it runs. Import it at the top.`)
    }
    if (ts.isTypeReferenceNode(at) && at.typeName.getText() === 'Database') found.add('Database')
    if (ts.isIdentifier(at)) {
      const parent = at.parent
      const isMember = ts.isPropertyAccessExpression(parent) && parent.name === at
      const isKey = ts.isPropertyAssignment(parent) && parent.name === at
      if (!isMember && !isKey) found.add(at.text)
    }
    // Inside a type, only another mention of a connection matters.
    ts.forEachChild(at, (child) => {
      if (ts.isTypeNode(at) && ts.isIdentifier(child)) return
      if (ts.isTypeQueryNode(at)) return
      visit(child)
    })
  }
  visit(node)
  // A parameter hides whatever else goes by its name.
  const value = ts.isVariableDeclaration(node) ? node.initializer : node
  if (value && ts.isFunctionLike(value)) {
    for (const { name } of value.parameters) found.delete(name.getText())
  }
  return found
}

function reachesDatabase(file: string, name: string, seen = new Set<string>()): boolean {
  if (file.startsWith('src/db/')) return true
  if (seen.has(`${file} ${name}`)) return false
  seen.add(`${file} ${name}`)
  const { names, imports, passedOn } = read(file)
  if (name === '*') return [...names.keys()].some((n) => reachesDatabase(file, n, seen))
  const node = names.get(name)
  if (!node) {
    const from = passedOn.get(name) ?? imports.get(name)
    return from !== undefined && reachesDatabase(from.file, from.name, seen)
  }
  return [...namesIn(node)].some((used) => {
    if (names.has(used)) return reachesDatabase(file, used, seen)
    const imported = imports.get(used)
    return imported !== undefined && reachesDatabase(imported.file, imported.name, seen)
  })
}

export type Operation = {
  file: string
  name: string
  /**
   * How a request gets to it. A page, an action and a handler are given
   * whatever the request says, so nothing in it has been checked. A function is
   * only called by one of those.
   */
  kind: 'page' | 'action' | 'handler' | 'function'
  run: (...given: never[]) => unknown
}

/** Every function that reaches the database, in every file that answers a request. */
export async function findOperations(): Promise<Operation[]> {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((file) => `src/${file.split(path.sep).join('/')}`)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && SCANNED(file))
    .sort()
  const found: Operation[] = []
  for (const file of files) {
    const { exported, isActionFile } = read(file)
    if (![...read(file).names.keys()].some((name) => reachesDatabase(file, name))) continue
    // What the file really exports, so that no way of writing an export goes unseen.
    const real: Record<string, unknown> = await import(/* @vite-ignore */ path.resolve(file))
    for (const [name, value] of Object.entries(real)) {
      // Part of a query is not a query.
      if (is(value, SQL)) continue
      if (typeof value === 'function' && !exported.has(name)) {
        throw new Error(`${file} exports ${name} in a way this cannot follow. Declare it there.`)
      }
      if (!reachesDatabase(file, name)) continue
      if (typeof value !== 'function') {
        throw new Error(`${file} exports ${name}, which holds queries. Export each as a function.`)
      }
      const kind = file.endsWith('/route.ts')
        ? 'handler'
        : file.startsWith('src/app/')
          ? 'page'
          : isActionFile
            ? 'action'
            : 'function'
      found.push({ file, name, kind, run: value as Operation['run'] })
    }
  }
  return found
}
