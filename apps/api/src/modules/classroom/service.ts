import {
  ANIMAL_IDS,
  type AnimalId,
  allocateAvatars,
  type ClassDetail,
  type ClassSummary,
  type CreateClassRequest,
  MAX_CLASS_SIZE,
  normalizeName,
  type PasteRosterRequest,
  type PasteRosterResponse,
  planRoster,
  rosterNames,
  type Student,
  type UpdateClassRequest,
} from '@vonhac/contracts'
import { type SqlDb, transaction } from '../../db/sql'
import { HttpError, notFound } from '../../http/errors'
import { randomCode, randomId, randomIndex } from '../../lib/ids'
import { hashSecret } from '../../lib/password'
import type { ClassRow, ClassroomRepository, StudentRow } from './repository'

const MAX_CLASSES_PER_TEACHER = 100

export const toSummary = (r: ClassRow): ClassSummary => ({
  id: r.id,
  name: r.name,
  grade: r.grade,
  joinCode: r.join_code,
  pictureCodeEnabled: r.picture_code_enabled === 1,
  studentCount: r.student_count,
})

export const toStudent = (r: StudentRow): Student => {
  const s: Student = {
    id: r.id,
    displayName: r.display_name,
    animal: r.animal,
    color: r.color,
    hasPictureCode: r.picture_hash !== null,
  }
  if (r.last_active_at !== null) s.lastActiveAt = new Date(r.last_active_at).toISOString()
  return s
}

export interface ClassroomHooks {
  /** Called just before a class is deleted (the live module ends its running streams). */
  classDeleting(classId: string): void
}

export class ClassroomService {
  constructor(
    private readonly db: SqlDb,
    readonly repo: ClassroomRepository,
    private readonly now: () => number,
    private readonly hooks: ClassroomHooks,
  ) {}

  private owned(teacherId: string, classId: string): ClassRow {
    const row = this.repo.getClass(teacherId, classId)
    if (!row) throw notFound('class')
    return row
  }

  list(teacherId: string): ClassSummary[] {
    return this.repo.listClasses(teacherId).map(toSummary)
  }

  create(teacherId: string, req: CreateClassRequest): ClassSummary {
    if (this.repo.countClasses(teacherId) >= MAX_CLASSES_PER_TEACHER) {
      throw new HttpError('conflict', 'too many classes')
    }
    const id = randomId()
    this.repo.insertClass(id, teacherId, req.name, req.grade, this.freshJoinCode(), this.now())
    return toSummary(this.owned(teacherId, id))
  }

  detail(teacherId: string, classId: string): ClassDetail {
    const row = this.owned(teacherId, classId)
    return { class: toSummary(row), students: this.repo.listStudents(classId).map(toStudent) }
  }

  update(teacherId: string, classId: string, req: UpdateClassRequest): ClassSummary {
    this.owned(teacherId, classId)
    const patch: Parameters<ClassroomRepository['updateClass']>[1] = {}
    if (req.name !== undefined) patch.name = req.name
    if (req.grade !== undefined) patch.grade = req.grade
    if (req.pictureCodeEnabled !== undefined) patch.pictureCodeEnabled = req.pictureCodeEnabled
    if (req.regenerateJoinCode) patch.joinCode = this.freshJoinCode()
    this.repo.updateClass(classId, patch)
    return toSummary(this.owned(teacherId, classId))
  }

  /** End-of-year deletion: the class, its students and everything that references them. */
  remove(teacherId: string, classId: string): void {
    this.owned(teacherId, classId)
    this.hooks.classDeleting(classId)
    this.repo.deleteClass(classId)
  }

  pasteRoster(teacherId: string, classId: string, req: PasteRosterRequest): PasteRosterResponse {
    this.owned(teacherId, classId)
    return transaction(this.db, () => {
      const existing = this.repo.listStudents(classId)
      const plan = planRoster(
        existing.map((s) => s.display_name),
        rosterNames(req),
      )
      const avatars = allocateAvatars(
        existing.map((s) => ({ animal: s.animal, color: s.color })),
        Math.min(plan.toCreate.length, MAX_CLASS_SIZE),
      )
      const created: Student[] = []
      avatars.forEach((a, i) => {
        const name = plan.toCreate[i] as string
        const id = randomId()
        this.repo.insertStudent(
          classId,
          { id, display_name: name, animal: a.animal, color: a.color },
          this.now(),
        )
        created.push({
          id,
          displayName: name,
          animal: a.animal,
          color: a.color,
          hasPictureCode: false,
        })
      })
      return { created, skipped: plan.skipped, overflow: plan.toCreate.slice(avatars.length) }
    })
  }

  private student(teacherId: string, classId: string, studentId: string): StudentRow {
    this.owned(teacherId, classId)
    const row = this.repo.getStudent(classId, studentId)
    if (!row) throw notFound('student')
    return row
  }

  renameStudent(teacherId: string, classId: string, studentId: string, name: string): Student {
    const row = this.student(teacherId, classId, studentId)
    const key = normalizeName(name)
    const clash = this.repo
      .listStudents(classId)
      .some((s) => s.id !== row.id && normalizeName(s.display_name) === key)
    if (clash) throw new HttpError('conflict', 'another student already has this name')
    this.repo.renameStudent(studentId, name)
    return toStudent({ ...row, display_name: name })
  }

  removeStudent(teacherId: string, classId: string, studentId: string): void {
    this.student(teacherId, classId, studentId)
    this.repo.deleteStudent(studentId)
  }

  /** New random 4-animal code; only its salted slow hash is stored. Returned once. */
  async issuePictureCode(
    teacherId: string,
    classId: string,
    studentId: string,
  ): Promise<AnimalId[]> {
    this.student(teacherId, classId, studentId)
    const code = Array.from(
      { length: 4 },
      () => ANIMAL_IDS[randomIndex(ANIMAL_IDS.length)] as AnimalId,
    )
    this.repo.setPictureHash(studentId, await hashSecret(code.join('-')))
    return code
  }

  clearPictureCode(teacherId: string, classId: string, studentId: string): void {
    this.student(teacherId, classId, studentId)
    this.repo.setPictureHash(studentId, null)
  }

  private freshJoinCode(): string {
    for (let i = 0; i < 20; i++) {
      const code = randomCode(6)
      if (!this.repo.joinCodeTaken(code)) return code
    }
    throw new Error('could not allocate a join code')
  }
}
