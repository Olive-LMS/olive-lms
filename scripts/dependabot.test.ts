// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Update {
  'package-ecosystem': string
  ignore?: { 'dependency-name': string; versions?: string[] }[]
}

describe('dependency updates', () => {
  it.each([
    ['npm', '@types/node'],
    ['docker', 'node'],
  ])('from %s stop %s at the newest major version the runtime allows', (ecosystem, dependency) => {
    const { engines } = JSON.parse(readFileSync('package.json', 'utf8'))
    const firstRefused = /<(\d+)$/.exec(engines.node)?.[1]
    expect(firstRefused, `engines.node "${engines.node}" does not end in <major`).toBeDefined()

    const { updates }: { updates: Update[] } = parse(readFileSync('.github/dependabot.yml', 'utf8'))
    const source = updates.find((update) => update['package-ecosystem'] === ecosystem)
    const rule = source?.ignore?.find((ignored) => ignored['dependency-name'] === dependency)
    expect(rule?.versions).toEqual([`>=${firstRefused}`])
  })
})
