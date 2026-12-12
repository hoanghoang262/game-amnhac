import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { MIGRATIONS, migrate, schemaVersion } from './migrations'
import type { SqlDb } from './sql'

describe('migrate', () => {
  it('applies every migration once and is idempotent', () => {
    const db = new DatabaseSync(':memory:') as unknown as SqlDb
    expect(migrate(db)).toBe(MIGRATIONS.length)
    expect(migrate(db)).toBe(MIGRATIONS.length)
    expect(schemaVersion(db)).toBe(MIGRATIONS.length)
  })
  it('rolls a failing migration back and keeps the old version', () => {
    const db = new DatabaseSync(':memory:') as unknown as SqlDb
    migrate(db, ['CREATE TABLE a (x)'])
    expect(() => migrate(db, ['CREATE TABLE a (x)', 'CREATE TABLE b (x); BOGUS'])).toThrow()
    expect(schemaVersion(db)).toBe(1)
  })
})
