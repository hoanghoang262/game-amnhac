/**
 * The slice of SQLite the app needs. `bun:sqlite` (production, opened in main.ts) and `node:sqlite`
 * (unit tests under Node) both satisfy it, so repositories never import a driver.
 */

export type SqlValue = string | number | bigint | null | Uint8Array

export interface SqlStatement {
  run(...params: SqlValue[]): unknown
  get(...params: SqlValue[]): unknown
  all(...params: SqlValue[]): unknown[]
}

export interface SqlDb {
  exec(sql: string): unknown
  prepare(sql: string): SqlStatement
}

export function one<T>(stmt: SqlStatement, ...params: SqlValue[]): T | undefined {
  const row = stmt.get(...params)
  return row === null || row === undefined ? undefined : (row as T)
}

export function many<T>(stmt: SqlStatement, ...params: SqlValue[]): T[] {
  return stmt.all(...params) as T[]
}

/** Run `fn` in one write transaction (not re-entrant). */
export function transaction<T>(db: SqlDb, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
