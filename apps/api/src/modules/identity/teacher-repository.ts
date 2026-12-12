import { one, type SqlDb } from '../../db/sql'
import type { Teacher } from './types'

interface TeacherRow {
  id: string
  email: string
  display_name: string
  school: string
}

const toTeacher = (r: TeacherRow): Teacher => ({
  id: r.id,
  email: r.email,
  displayName: r.display_name,
  school: r.school,
})

export class TeacherRepository {
  constructor(private readonly db: SqlDb) {}

  /** Insert on first sight, then read back (the unique email makes this race-free). */
  upsertByEmail(email: string, newId: string, displayName: string, nowMs: number): Teacher {
    this.db
      .prepare(
        'INSERT INTO teacher (id, email, display_name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
      )
      .run(newId, email, displayName, nowMs)
    const row = one<TeacherRow>(
      this.db.prepare('SELECT id, email, display_name, school FROM teacher WHERE email = ?'),
      email,
    )
    if (!row) throw new Error('teacher upsert failed')
    return toTeacher(row)
  }
}
