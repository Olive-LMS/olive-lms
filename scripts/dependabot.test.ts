// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

interface Update {
  'package-ecosystem': string
  ignore?: { 'dependency-name': string; versions?: string[] }[]
}

describe('dependency updates', () => {
  it('stop Node types at the newest major version the runtime allows', () => {
    const { engines } = JSON.parse(readFileSync('package.json', 'utf8'))
    const firstRefused = /<(\d+)$/.exec(engines.node)?.[1]
    expect(firstRefused, `engines.node "${engines.node}" does not end in <major`).toBeDefined()

    const { updates }: { updates: Update[] } = parse(readFileSync('.github/dependabot.yml', 'utf8'))
    const npm = updates.find((update) => update['package-ecosystem'] === 'npm')
    const types = npm?.ignore?.find((rule) => rule['dependency-name'] === '@types/node')
    expect(types?.versions).toEqual([`>=${firstRefused}`])
  })
})
