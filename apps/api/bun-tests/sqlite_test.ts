import { Database } from 'bun:sqlite'
import { describe, expect, test } from 'bun:test'
import { configureDb, MIGRATIONS, migrate, schemaVersion } from '../src/db/migrations'

// Smoke test against the real production driver. Run with `bun run test:bun` (not by vitest).
describe('bun:sqlite', () => {
  test('migrates, enforces foreign keys and cascades a class delete', () => {
    const db = new Database(':memory:')
    configureDb(db)
    expect(migrate(db)).toBe(MIGRATIONS.length)
    expect(schemaVersion(db)).toBe(MIGRATIONS.length)
    expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 })

    db.prepare(
      "INSERT INTO teacher (id, email, display_name, created_at) VALUES ('t', 'a@b.co', 'a', 1)",
    ).run()
    db.prepare(
      "INSERT INTO class (id, teacher_id, name, grade, join_code, created_at) VALUES ('c', 't', '2A', 2, 'ABC234', 1)",
    ).run()
    db.prepare(
      "INSERT INTO student (id, class_id, display_name, animal, color, created_at) VALUES ('s', 'c', 'An', 'meo', 'cam', 1)",
    ).run()
    expect(() =>
      db
        .prepare(
          "INSERT INTO student (id, class_id, display_name, animal, color, created_at) VALUES ('x', 'nope', 'B', 'ca', 'luc', 1)",
        )
        .run(),
    ).toThrow()

    db.prepare("DELETE FROM class WHERE id = 'c'").run()
    expect(db.prepare('SELECT COUNT(*) AS n FROM student').get()).toEqual({ n: 0 })
  })

  test('a file database runs in WAL mode', () => {
    const path = `${process.env.TMPDIR ?? '/tmp'}/vonhac-bun-${crypto.randomUUID()}.sqlite`
    const db = new Database(path, { create: true })
    configureDb(db)
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' })
    db.close()
  })
})
