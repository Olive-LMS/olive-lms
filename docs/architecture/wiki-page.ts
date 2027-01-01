import { format, resolveConfig } from 'prettier'
import { listOf, type ArchitectureModel } from './load'

export const WIKI_PAGE = 'docs/wiki/Architecture-Map.md'

type View = ReturnType<ArchitectureModel['view']>['$view']
type Node = View['nodes'][number]
type Edge = View['edges'][number]

/** Fills dark enough for white text in either of GitHub's themes. */
const FILL: Record<string, string> = {
  indigo: '#4338ca',
  sky: '#0369a1',
  red: '#b91c1c',
  blue: '#1d4ed8',
  amber: '#92400e',
  plum: '#6b21a8',
  green: '#166534',
  slate: '#475569',
  gray: '#525252',
  muted: '#475569',
}

const SECTIONS = [
  { heading: null, views: ['index'] },
  { heading: 'Inside the application', views: ['server', 'learning', 'teaching'] },
  { heading: 'The data', views: ['data'] },
  {
    heading: 'What happens when',
    views: ['readingAScreen', 'handingInWork', 'readingAFile', 'runningAJob', 'changingACourse'],
  },
  { heading: 'Where it runs', views: ['running'] },
] as const

const idOf = (id: string) => id.replace(/\W/g, '_')
const quoted = (text: string) => `"${text.replaceAll('"', '#quot;')}"`
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

const SHAPES: Partial<Record<string, [string, string]>> = {
  person: ['([', '])'],
  cylinder: ['[(', ')]'],
  storage: ['[(', ')]'],
  bucket: ['[(', ')]'],
}

function flowchart(view: View): string {
  const lines = [`flowchart ${view._type === 'dynamic' ? 'LR' : view.autoLayout.direction}`]
  const groups: string[] = []
  const unused: string[] = []
  const byColour = new Map<string, string[]>()

  const draw = (node: Node, indent: string) => {
    const id = idOf(node.id)
    if (node.children.length > 0) {
      lines.push(`${indent}subgraph ${id}[${quoted(node.title)}]`)
      for (const child of view.nodes) if (child.parent === node.id) draw(child, `${indent}  `)
      lines.push(`${indent}end`)
      groups.push(id)
      return
    }
    const [open, close] = SHAPES[node.shape] ?? ['[', ']']
    lines.push(`${indent}${id}${open}${quoted(node.title)}${close}`)
    if (node.tags.some((tag) => tag === 'unused' || tag === 'declared')) unused.push(id)
    else byColour.set(node.color, [...(byColour.get(node.color) ?? []), id])
  }
  for (const node of view.nodes) if (node.parent === null) draw(node, '  ')

  for (const edge of view.edges) {
    // Several arrows merged into one have no single thing to say.
    const label = edge.label && edge.label !== '[...]' ? `|${quoted(edge.label)}|` : ''
    lines.push(`  ${idOf(edge.source)} -->${label} ${idOf(edge.target)}`)
  }

  for (const [colour, ids] of byColour) {
    const fill = FILL[colour]
    if (!fill) throw new Error(`No Mermaid fill for the colour "${colour}"`)
    lines.push(`  classDef ${colour} fill:${fill},stroke:${fill},color:#fff`)
    lines.push(`  class ${ids.join(',')} ${colour}`)
  }
  // No fill and no text colour, so both follow whichever theme GitHub is showing.
  if (unused.length > 0) {
    lines.push('  classDef unused fill:transparent,stroke:#64748b,stroke-dasharray:5 4')
    lines.push(`  class ${unused.join(',')} unused`)
  }
  if (groups.length > 0) {
    lines.push('  classDef group fill:transparent,stroke:#64748b')
    lines.push(`  class ${groups.join(',')} group`)
  }
  return lines.join('\n')
}

type Flow = Extract<View, { _type: 'dynamic' }>['flow'][number]

function sequence(view: Extract<View, { _type: 'dynamic' }>): string {
  const lines = ['sequenceDiagram', '  autonumber']
  for (const node of view.nodes) {
    const kind = node.shape === 'person' ? 'actor' : 'participant'
    lines.push(`  ${kind} ${idOf(node.id)} as ${node.title}`)
  }
  const step = (edge: Edge, indent: string) => {
    const arrow = edge.dir === 'back' ? '-->>' : '->>'
    const what = [edge.label, edge.technology && `(${edge.technology})`].filter(Boolean).join(' ')
    lines.push(`${indent}${idOf(edge.source)}${arrow}${idOf(edge.target)}: ${what}`)
  }
  const walk = (flow: readonly Flow[], indent: string) => {
    for (const item of flow) {
      if (typeof item === 'string') {
        const edge = view.edges.find((candidate) => candidate.id === item)
        if (!edge) throw new Error(`${view.id} has no step ${item}`)
        step(edge, indent)
      } else if (item._type === 'alt') {
        item.flow.forEach((branch, index) => {
          lines.push(`${indent}${index === 0 ? 'alt' : 'else'} ${branch.title ?? ''}`)
          walk(branch.flow, `${indent}  `)
        })
        lines.push(`${indent}end`)
      } else {
        throw new Error(`${view.id} uses "${item._type}", which this page cannot draw`)
      }
    }
  }
  walk(view.flow, '  ')
  return lines.join('\n')
}

/** What each fill means, read from the kinds in use, so a colour is never the only clue. */
function legend(model: ArchitectureModel): string {
  const meanings = new Map<string, Set<string>>()
  for (const element of model.elements()) {
    const { notation } = element.$element
    if (element.kind === 'layer' || !notation) continue
    const meaning = notation.toLowerCase()
    meanings.set(element.color, (meanings.get(element.color) ?? new Set()).add(meaning))
  }
  const entries = [...meanings].map(([colour, names]) => `${colour} is ${[...names].join(', ')}`)
  return `Colours: ${entries.join('; ')}.`
}

function parts(model: ArchitectureModel): string {
  const rows = [...model.elements()].flatMap((element) => {
    const paths = [...listOf(element.getMetadata('path')), ...listOf(element.getMetadata('schema'))]
    if (paths.length === 0) return []
    const parent = element.parent ? `${element.parent.title}: ` : ''
    const where = paths.map((path) => `\`${path}\``).join(', ')
    return `| ${parent}${element.title} | ${where} | ${oneLine(element.description.text ?? '')} |`
  })
  return ['| Part | Where | What it does |', '| --- | --- | --- |', ...rows].join('\n')
}

/** The wiki page, drawn from the model. GitHub renders Mermaid; it does not render LikeC4. */
export async function renderWikiPage(model: ArchitectureModel): Promise<string> {
  const shown: readonly string[] = SECTIONS.flatMap((section) => section.views)
  const missing = [...model.views()].map((view) => view.id).filter((id) => !shown.includes(id))
  if (missing.length > 0) throw new Error(`No section of the wiki page shows ${missing.join(', ')}`)

  const page = [
    '# Architecture Map',
    '<!-- Written by `pnpm map:wiki` from docs/architecture/*.c4. Edit those, not this. -->',
    'Every part of Olive, and every arrow between them. The arrows are the imports and foreign ' +
      'keys in the code: a test fails when the two disagree. For why it is built this way, see ' +
      '[Architecture Overview](Architecture-Overview).',
    'To move around in it, run `pnpm map` in the repository. To change it, edit ' +
      '`docs/architecture/model.c4` and run `pnpm map:wiki`.',
    legend(model),
  ]
  for (const { heading, views } of SECTIONS) {
    if (heading) page.push(`## ${heading}`)
    for (const id of views) {
      const view = model.view(id).$view
      const title = model.view(id).title ?? id
      page.push(`${heading ? '###' : '##'} ${title}`)
      const description = model.view(id).description.text
      if (description) page.push(description)
      const drawing = view._type === 'dynamic' ? sequence(view) : flowchart(view)
      page.push('```mermaid\n' + drawing + '\n```')
    }
  }
  page.push('## Where each part lives', parts(model))

  const options = await resolveConfig(WIKI_PAGE)
  return format(page.join('\n\n'), { ...options, filepath: WIKI_PAGE })
}
