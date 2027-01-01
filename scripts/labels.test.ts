// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { syncLabels, type Label } from './labels'

const LABELS: Label[] = [
  { name: 'area:docs', color: '0075ca', description: '' },
  { name: 'bug', color: 'd73a4a', description: "Something isn't working" },
]

function sync(args: string[]) {
  const ran: string[][] = []
  const printed: string[] = []
  syncLabels(
    LABELS,
    args,
    (command) => ran.push(command),
    (line) => printed.push(line),
  )
  return { ran, printed }
}

describe('syncing labels', () => {
  it('creates or updates each label', () => {
    expect(sync([]).ran).toEqual([
      ['label', 'create', 'area:docs', '--color', '0075ca', '--description', '', '--force'],
      [
        'label',
        'create',
        'bug',
        '--color',
        'd73a4a',
        '--description',
        "Something isn't working",
        '--force',
      ],
    ])
  })

  it('runs nothing on a dry run, and prints what it would run', () => {
    const { ran, printed } = sync(['--dry-run'])
    expect(ran).toEqual([])
    expect(printed).toHaveLength(LABELS.length)
    expect(printed[0]).toContain('"area:docs"')
  })

  it('refuses an argument it does not know, before running anything', () => {
    const ran: string[][] = []
    expect(() =>
      syncLabels(
        LABELS,
        ['--dryrun'],
        (command) => ran.push(command),
        () => {},
      ),
    ).toThrow('--dryrun')
    expect(ran).toEqual([])
  })
})

describe('the labels file', () => {
  const labels: Label[] = JSON.parse(readFileSync('.github/labels.json', 'utf8'))

  it('names each label once, whatever the capitals', () => {
    const names = labels.map((label) => label.name.toLowerCase())
    expect(names.length).toBeGreaterThan(0)
    expect(new Set(names).size).toBe(names.length)
  })

  it('gives each label a colour GitHub accepts', () => {
    expect(labels.filter((label) => !/^[0-9a-f]{6}$/i.test(label.color))).toEqual([])
  })
})
