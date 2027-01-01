import { describe, it, expect } from 'vitest'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { organizations } from './organizations'

describe('organizations table', () => {
  const config = getTableConfig(organizations)
  const columns = Object.fromEntries(config.columns.map((c) => [c.name, c]))

  it('is named "organizations"', () => {
    expect(config.name).toBe('organizations')
  })

  it('has a uuid primary key', () => {
    expect(columns.id.primary).toBe(true)
    expect(columns.id.dataType).toBe('string')
  })

  it('requires a name', () => {
    expect(columns.name.notNull).toBe(true)
  })

  it('requires a unique slug', () => {
    expect(columns.slug.notNull).toBe(true)
    expect(columns.slug.isUnique).toBe(true)
  })

  it('requires a time zone and a locale', () => {
    expect(columns.time_zone.notNull).toBe(true)
    expect(columns.locale.notNull).toBe(true)
  })

  it('stamps creation time', () => {
    expect(columns.created_at.notNull).toBe(true)
  })
})
