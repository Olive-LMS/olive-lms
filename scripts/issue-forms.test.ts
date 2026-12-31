// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

// GitHub leaves a form it cannot read out of the chooser without failing any
// check, so what it needs of one is checked here.

const DIRECTORY = '.github/ISSUE_TEMPLATE'

interface Field {
  type: string
  id?: string
  attributes?: { label?: string }
}

interface Form {
  name?: string
  description?: string
  type?: string
  body: Field[]
}

const files = readdirSync(DIRECTORY).filter((file) => file !== 'config.yml')
const form = (file: string): Form => parse(readFileSync(`${DIRECTORY}/${file}`, 'utf8'))

describe('the issue forms', () => {
  it('offer one form for each issue type of the organisation', () => {
    expect(files.map((file) => form(file).type).sort()).toEqual(['Bug', 'Feature', 'Task'])
  })

  it.each(files)('%s has what GitHub needs to show it', (file) => {
    const { name, description, body } = form(file)
    expect(name).toBeTruthy()
    expect(description).toBeTruthy()

    const fields = body.filter((field) => field.type !== 'markdown')
    expect(fields.length).toBeGreaterThan(0)
    for (const field of fields) {
      expect(['textarea', 'input', 'dropdown', 'checkboxes', 'upload']).toContain(field.type)
      expect(field.attributes?.label).toBeTruthy()
      expect(field.id).toMatch(/^[\w-]+$/)
    }
    const ids = fields.map((field) => field.id)
    const labels = fields.map((field) => field.attributes?.label)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(labels).size).toBe(labels.length)
  })
})
