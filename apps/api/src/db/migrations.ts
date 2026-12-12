import type { SqlDb } from './sql'
import { many, transaction } from './sql'

/**
 * Versioned schema. Append only: never edit a released entry. The applied version lives in
 * `PRAGMA user_version`, so a migration and its version bump commit together.
 */
export const MIGRATIONS: readonly string[] = [
  // 1: identity, classroom, lessons, live sessions
  `
  CREATE TABLE teacher (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    school TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE class (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES teacher(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    grade INTEGER NOT NULL CHECK (grade IN (1, 2, 3)),
    join_code TEXT NOT NULL UNIQUE,
    picture_code_enabled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX class_teacher ON class(teacher_id);
  CREATE TABLE student (
    id TEXT PRIMARY KEY,
    class_id TEXT NOT NULL REFERENCES class(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    animal TEXT NOT NULL,
    color TEXT NOT NULL,
    picture_hash TEXT,
    last_active_at INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (class_id, animal, color)
  );
  CREATE INDEX student_class ON student(class_id);
  CREATE TABLE lesson (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES teacher(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    steps_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX lesson_teacher ON lesson(teacher_id);
  CREATE TABLE live_session (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL REFERENCES teacher(id) ON DELETE CASCADE,
    class_id TEXT NOT NULL REFERENCES class(id) ON DELETE CASCADE,
    tv_code TEXT NOT NULL UNIQUE,
    ended INTEGER NOT NULL DEFAULT 0,
    state_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX live_session_class ON live_session(class_id);
  `,
  // 2: when a session ended (public TV links expire after a grace period)
  'ALTER TABLE live_session ADD COLUMN ended_at INTEGER',
]

/** Per-connection pragmas: WAL for concurrent readers, foreign keys for the end-of-year cascade. */
export function configureDb(db: SqlDb): void {
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec('PRAGMA busy_timeout = 5000')
  db.exec('PRAGMA synchronous = NORMAL')
}

export function schemaVersion(db: SqlDb): number {
  const rows = many<{ user_version: number }>(db.prepare('PRAGMA user_version'))
  return rows[0]?.user_version ?? 0
}

/** Apply pending migrations in order; returns the resulting version. */
export function migrate(db: SqlDb, migrations: readonly string[] = MIGRATIONS): number {
  let version = schemaVersion(db)
  while (version < migrations.length) {
    const next = version + 1
    transaction(db, () => {
      db.exec(migrations[version] as string)
      db.exec(`PRAGMA user_version = ${next}`)
    })
    version = next
  }
  return version
}
