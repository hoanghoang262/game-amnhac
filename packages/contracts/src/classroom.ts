import { ANIMAL_IDS, type AnimalId, COLOR_IDS, type ColorId } from './catalogue'
import type { LevelId } from './primitives'
import { MAX_NAME_LENGTH, splitRosterText } from './roster'
import {
  arr,
  at,
  bad,
  bool,
  id,
  int,
  iso,
  oneOf,
  opt,
  type Parsed,
  rec,
  run,
  str,
} from './validate'

/** Classroom module: classes, students, roster paste, class settings. */

export type Grade = LevelId
export const MAX_CLASS_NAME_LENGTH = 20

export interface ClassSummary {
  id: string
  /** e.g. "2A3". */
  name: string
  grade: Grade
  /** Short code students type (or scan as QR) to join. */
  joinCode: string
  pictureCodeEnabled: boolean
  studentCount: number
}

export interface Student {
  id: string
  displayName: string
  animal: AnimalId
  color: ColorId
  /** Whether a picture code is set (the code itself is never readable again, see `PictureCodeResponse`). */
  hasPictureCode: boolean
  lastActiveAt?: string
}

/** Returned once when a teacher issues or resets a student's picture code. */
export interface PictureCodeResponse {
  pictureCode: AnimalId[]
}

/** What a student (or a TV tile) may see of a classmate. Never contains the picture code. */
export interface StudentRef {
  id: string
  displayName: string
  animal: AnimalId
  color: ColorId
}

export interface ClassDetail {
  class: ClassSummary
  students: Student[]
}

export interface CreateClassRequest {
  name: string
  grade: Grade
}

export interface UpdateClassRequest {
  name?: string
  grade?: Grade
  pictureCodeEnabled?: boolean
  /** Issue a new join code (the old one stops working). */
  regenerateJoinCode?: boolean
}

/** Either raw multi-line text or an explicit list of names. */
export type PasteRosterRequest = { text: string } | { names: string[] }

export interface PasteRosterResponse {
  created: Student[]
  /** Names skipped as duplicates of an existing or earlier name. */
  skipped: string[]
  /** Names dropped because the class is full (42 avatars). */
  overflow: string[]
}

export interface UpdateStudentRequest {
  displayName: string
}

export const MAX_ROSTER_PASTE = 100

export function readStudentRef(v: unknown, path = 'student'): StudentRef {
  const o = rec(v, path)
  return {
    id: id(o.id, at(path, 'id')),
    displayName: str(o.displayName, at(path, 'displayName'), MAX_NAME_LENGTH),
    animal: oneOf(o.animal, at(path, 'animal'), ANIMAL_IDS),
    color: oneOf(o.color, at(path, 'color'), COLOR_IDS),
  }
}

export function readClassSummary(v: unknown, path = 'class'): ClassSummary {
  const o = rec(v, path)
  return {
    id: id(o.id, at(path, 'id')),
    name: str(o.name, at(path, 'name'), MAX_CLASS_NAME_LENGTH),
    grade: oneOf(o.grade, at(path, 'grade'), [1, 2, 3] as const),
    joinCode: str(o.joinCode, at(path, 'joinCode'), 12),
    pictureCodeEnabled: bool(o.pictureCodeEnabled, at(path, 'pictureCodeEnabled')),
    studentCount: int(o.studentCount, at(path, 'studentCount'), 0, 1000),
  }
}

export function readStudent(v: unknown, path = 'student'): Student {
  const o = rec(v, path)
  const s: Student = {
    ...readStudentRef(o, path),
    hasPictureCode: bool(o.hasPictureCode, at(path, 'hasPictureCode')),
  }
  const last = opt(o, 'lastActiveAt', iso, `${path}.`)
  if (last !== undefined) s.lastActiveAt = last
  return s
}

export const parseClassSummary = (d: unknown): Parsed<ClassSummary> =>
  run(() => readClassSummary(d))
export const parseStudent = (d: unknown): Parsed<Student> => run(() => readStudent(d))

export const parseClassDetail = (d: unknown): Parsed<ClassDetail> =>
  run(() => {
    const o = rec(d, 'body')
    return {
      class: readClassSummary(o.class, 'class'),
      students: arr(o.students, 'students', 200).map((s, i) => readStudent(s, `students[${i}]`)),
    }
  })

export const parseCreateClassRequest = (d: unknown): Parsed<CreateClassRequest> =>
  run(() => {
    const o = rec(d, 'body')
    return {
      name: str(o.name, 'name', MAX_CLASS_NAME_LENGTH),
      grade: oneOf(o.grade, 'grade', [1, 2, 3] as const),
    }
  })

export const parseUpdateClassRequest = (d: unknown): Parsed<UpdateClassRequest> =>
  run(() => {
    const o = rec(d, 'body')
    const out: UpdateClassRequest = {}
    const name = opt(o, 'name', (v, p) => str(v, p, MAX_CLASS_NAME_LENGTH))
    const grade = opt(o, 'grade', (v, p) => oneOf(v, p, [1, 2, 3] as const))
    const pic = opt(o, 'pictureCodeEnabled', bool)
    const regen = opt(o, 'regenerateJoinCode', bool)
    if (name !== undefined) out.name = name
    if (grade !== undefined) out.grade = grade
    if (pic !== undefined) out.pictureCodeEnabled = pic
    if (regen !== undefined) out.regenerateJoinCode = regen
    return out
  })

export const parsePasteRosterRequest = (d: unknown): Parsed<PasteRosterRequest> =>
  run(() => {
    const o = rec(d, 'body')
    if (o.text !== undefined && o.names !== undefined) {
      return bad('body', 'give either text or names, not both')
    }
    if (o.text !== undefined) {
      const text = str(o.text, 'text', 20000, 0)
      if (splitRosterText(text).length > MAX_ROSTER_PASTE) {
        return bad('text', `at most ${MAX_ROSTER_PASTE} names per paste`)
      }
      return { text }
    }
    return {
      names: arr(o.names, 'names', MAX_ROSTER_PASTE).map((n, i) =>
        str(n, `names[${i}]`, MAX_NAME_LENGTH),
      ),
    }
  })

/** Names carried by a paste request, in order (text is split with `splitRosterText`). */
export function rosterNames(req: PasteRosterRequest): string[] {
  return 'text' in req ? splitRosterText(req.text) : req.names
}

export const parsePasteRosterResponse = (d: unknown): Parsed<PasteRosterResponse> =>
  run(() => {
    const o = rec(d, 'body')
    const names = (v: unknown, p: string) =>
      arr(v, p, MAX_ROSTER_PASTE).map((n, i) => str(n, `${p}[${i}]`, MAX_NAME_LENGTH))
    return {
      created: arr(o.created, 'created', MAX_ROSTER_PASTE).map((s, i) =>
        readStudent(s, `created[${i}]`),
      ),
      skipped: names(o.skipped, 'skipped'),
      overflow: names(o.overflow, 'overflow'),
    }
  })

export const parseUpdateStudentRequest = (d: unknown): Parsed<UpdateStudentRequest> =>
  run(() => ({ displayName: str(rec(d, 'body').displayName, 'displayName', MAX_NAME_LENGTH) }))

export const parsePictureCodeResponse = (d: unknown): Parsed<PictureCodeResponse> =>
  run(() => {
    const a = arr(rec(d, 'body').pictureCode, 'pictureCode', 4)
    if (a.length !== 4) return bad('pictureCode', 'expected exactly 4 animals')
    return { pictureCode: a.map((x, i) => oneOf(x, `pictureCode[${i}]`, ANIMAL_IDS)) }
  })
