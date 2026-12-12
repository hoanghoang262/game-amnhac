import {
  type Lesson,
  type LessonInput,
  type LiveSession,
  parseLiveSession,
} from '@vonhac/contracts'
import { many, one, type SqlDb } from '../../db/sql'

interface LessonRow {
  id: string
  title: string
  steps_json: string
  updated_at: number
}

const toLesson = (r: LessonRow): Lesson => ({
  id: r.id,
  title: r.title,
  steps: JSON.parse(r.steps_json) as Lesson['steps'],
  updatedAt: new Date(r.updated_at).toISOString(),
})

function toSession(json: string): LiveSession {
  const p = parseLiveSession(JSON.parse(json))
  if (!p.ok) throw new Error(`stored live session is invalid: ${p.error}`)
  return p.value
}

/** Lessons and live sessions. Reads are scoped by teacher where the teacher is the caller. */
export class LiveRepository {
  constructor(private readonly db: SqlDb) {}

  // ----- lessons -----
  listLessons(teacherId: string): Lesson[] {
    return many<LessonRow>(
      this.db.prepare(
        'SELECT id, title, steps_json, updated_at FROM lesson WHERE teacher_id = ? ORDER BY updated_at DESC, rowid DESC',
      ),
      teacherId,
    ).map(toLesson)
  }

  getLesson(teacherId: string, lessonId: string): Lesson | undefined {
    const r = one<LessonRow>(
      this.db.prepare(
        'SELECT id, title, steps_json, updated_at FROM lesson WHERE id = ? AND teacher_id = ?',
      ),
      lessonId,
      teacherId,
    )
    return r && toLesson(r)
  }

  countLessons(teacherId: string): number {
    return one<{ n: number }>(
      this.db.prepare('SELECT COUNT(*) AS n FROM lesson WHERE teacher_id = ?'),
      teacherId,
    )?.n as number
  }

  insertLesson(id: string, teacherId: string, input: LessonInput, nowMs: number): void {
    this.db
      .prepare(
        'INSERT INTO lesson (id, teacher_id, title, steps_json, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(id, teacherId, input.title, JSON.stringify(input.steps), nowMs)
  }

  updateLesson(id: string, input: LessonInput, nowMs: number): void {
    this.db
      .prepare('UPDATE lesson SET title = ?, steps_json = ?, updated_at = ? WHERE id = ?')
      .run(input.title, JSON.stringify(input.steps), nowMs, id)
  }

  deleteLesson(id: string): void {
    this.db.prepare('DELETE FROM lesson WHERE id = ?').run(id)
  }

  // ----- live sessions -----
  insertSession(teacherId: string, s: LiveSession, nowMs: number): void {
    this.db
      .prepare(
        'INSERT INTO live_session (id, teacher_id, class_id, tv_code, ended, state_json, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)',
      )
      .run(s.id, teacherId, s.classId, s.tvCode, JSON.stringify(s), nowMs)
  }

  saveSession(s: LiveSession, nowMs: number): void {
    this.db
      .prepare(
        'UPDATE live_session SET state_json = ?, ended = ?, ended_at = CASE WHEN ? = 1 THEN COALESCE(ended_at, ?) ELSE NULL END WHERE id = ?',
      )
      .run(JSON.stringify(s), s.ended ? 1 : 0, s.ended ? 1 : 0, nowMs, s.id)
  }

  getOwnedSession(teacherId: string, id: string): LiveSession | undefined {
    const r = one<{ state_json: string }>(
      this.db.prepare('SELECT state_json FROM live_session WHERE id = ? AND teacher_id = ?'),
      id,
      teacherId,
    )
    return r && toSession(r.state_json)
  }

  /** By public TV code; an ended session stays reachable only until `endedAfterMs`. */
  getByTvCode(code: string, endedAfterMs: number): LiveSession | undefined {
    const r = one<{ state_json: string }>(
      this.db.prepare(
        'SELECT state_json FROM live_session WHERE tv_code = ? AND (ended = 0 OR ended_at > ?)',
      ),
      code,
      endedAfterMs,
    )
    return r && toSession(r.state_json)
  }

  activeForClass(classId: string): LiveSession[] {
    return many<{ state_json: string }>(
      this.db.prepare(
        'SELECT state_json FROM live_session WHERE class_id = ? AND ended = 0 ORDER BY created_at, rowid',
      ),
      classId,
    ).map((r) => toSession(r.state_json))
  }

  tvCodeTaken(code: string): boolean {
    return !!one(this.db.prepare('SELECT 1 AS x FROM live_session WHERE tv_code = ?'), code)
  }
}
