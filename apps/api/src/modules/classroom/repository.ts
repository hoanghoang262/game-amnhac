import type { AnimalId, ColorId } from '@vonhac/contracts'
import { many, one, type SqlDb } from '../../db/sql'

export interface ClassRow {
  id: string
  teacher_id: string
  name: string
  grade: 1 | 2 | 3
  join_code: string
  picture_code_enabled: number
  student_count: number
}

export interface StudentRow {
  id: string
  class_id: string
  display_name: string
  animal: AnimalId
  color: ColorId
  picture_hash: string | null
  last_active_at: number | null
}

export interface NewStudent {
  id: string
  display_name: string
  animal: AnimalId
  color: ColorId
}

const CLASS_SELECT = `SELECT c.id, c.teacher_id, c.name, c.grade, c.join_code, c.picture_code_enabled,
  (SELECT COUNT(*) FROM student s WHERE s.class_id = c.id) AS student_count FROM class c`
const STUDENT_COLS = 'id, class_id, display_name, animal, color, picture_hash, last_active_at'

/** SQL for classes and students. Teacher-facing reads are always scoped by `teacher_id`. */
export class ClassroomRepository {
  constructor(private readonly db: SqlDb) {}

  listClasses(teacherId: string): ClassRow[] {
    return many<ClassRow>(
      this.db.prepare(`${CLASS_SELECT} WHERE c.teacher_id = ? ORDER BY c.created_at, c.rowid`),
      teacherId,
    )
  }

  getClass(teacherId: string, classId: string): ClassRow | undefined {
    return one<ClassRow>(
      this.db.prepare(`${CLASS_SELECT} WHERE c.id = ? AND c.teacher_id = ?`),
      classId,
      teacherId,
    )
  }

  /** Student side: lookup by the public code only. */
  getClassByJoinCode(code: string): ClassRow | undefined {
    return one<ClassRow>(this.db.prepare(`${CLASS_SELECT} WHERE c.join_code = ?`), code)
  }

  getClassById(classId: string): ClassRow | undefined {
    return one<ClassRow>(this.db.prepare(`${CLASS_SELECT} WHERE c.id = ?`), classId)
  }

  joinCodeTaken(code: string): boolean {
    return !!one(this.db.prepare('SELECT 1 AS x FROM class WHERE join_code = ?'), code)
  }

  countClasses(teacherId: string): number {
    return one<{ n: number }>(
      this.db.prepare('SELECT COUNT(*) AS n FROM class WHERE teacher_id = ?'),
      teacherId,
    )?.n as number
  }

  insertClass(
    id: string,
    teacherId: string,
    name: string,
    grade: number,
    joinCode: string,
    nowMs: number,
  ): void {
    this.db
      .prepare(
        'INSERT INTO class (id, teacher_id, name, grade, join_code, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(id, teacherId, name, grade, joinCode, nowMs)
  }

  updateClass(
    classId: string,
    patch: { name?: string; grade?: number; pictureCodeEnabled?: boolean; joinCode?: string },
  ): void {
    const sets: string[] = []
    const params: (string | number)[] = []
    const set = (column: string, value: string | number) => {
      sets.push(`${column} = ?`)
      params.push(value)
    }
    if (patch.name !== undefined) set('name', patch.name)
    if (patch.grade !== undefined) set('grade', patch.grade)
    if (patch.pictureCodeEnabled !== undefined) {
      set('picture_code_enabled', patch.pictureCodeEnabled ? 1 : 0)
    }
    if (patch.joinCode !== undefined) set('join_code', patch.joinCode)
    if (!sets.length) return
    this.db.prepare(`UPDATE class SET ${sets.join(', ')} WHERE id = ?`).run(...params, classId)
  }

  /** Cascades to students (and, through the schema, to everything hanging off them). */
  deleteClass(classId: string): void {
    this.db.prepare('DELETE FROM class WHERE id = ?').run(classId)
  }

  listStudents(classId: string): StudentRow[] {
    return many<StudentRow>(
      this.db.prepare(
        `SELECT ${STUDENT_COLS} FROM student WHERE class_id = ? ORDER BY created_at, rowid`,
      ),
      classId,
    )
  }

  getStudent(classId: string, studentId: string): StudentRow | undefined {
    return one<StudentRow>(
      this.db.prepare(`SELECT ${STUDENT_COLS} FROM student WHERE id = ? AND class_id = ?`),
      studentId,
      classId,
    )
  }

  insertStudent(classId: string, s: NewStudent, nowMs: number): void {
    this.db
      .prepare(
        'INSERT INTO student (id, class_id, display_name, animal, color, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(s.id, classId, s.display_name, s.animal, s.color, nowMs)
  }

  renameStudent(studentId: string, name: string): void {
    this.db.prepare('UPDATE student SET display_name = ? WHERE id = ?').run(name, studentId)
  }

  deleteStudent(studentId: string): void {
    this.db.prepare('DELETE FROM student WHERE id = ?').run(studentId)
  }

  setPictureHash(studentId: string, hash: string | null): void {
    this.db.prepare('UPDATE student SET picture_hash = ? WHERE id = ?').run(hash, studentId)
  }

  touchStudent(studentId: string, nowMs: number): void {
    this.db.prepare('UPDATE student SET last_active_at = ? WHERE id = ?').run(nowMs, studentId)
  }
}
