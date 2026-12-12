import { ANIMAL_IDS, type AnimalId, COLOR_IDS, type ColorId } from './catalogue'
import {
  type ClassSummary,
  type Grade,
  MAX_CLASS_NAME_LENGTH,
  readStudentRef,
  type StudentRef,
} from './classroom'
import { MAX_NAME_LENGTH } from './roster'
import { arr, at, bad, bool, id, oneOf, opt, type Parsed, rec, run, str } from './validate'

/** Identity module: teacher from Cloudflare Access, student session from class code + picked name. */

export interface TeacherMe {
  /** From the Cloudflare Access JWT. */
  email: string
  displayName: string
  school: string
}

export interface StudentSession {
  studentId: string
  classId: string
  className: string
  displayName: string
  animal: AnimalId
  color: ColorId
}

export interface JoinClassRequest {
  /** The class code typed or scanned (QR). Matching is case-insensitive on the server. */
  code: string
}

export interface JoinClassResponse {
  class: Pick<ClassSummary, 'id' | 'name'> & { grade: Grade }
  roster: StudentRef[]
  /** True when the student must also enter the 4-animal picture code after picking a name. */
  pictureCodeRequired: boolean
}

export const PICTURE_CODE_LENGTH = 4

export interface PickStudentRequest {
  /** The class code from `JoinClassRequest`; the server checks the student belongs to that class. */
  code: string
  studentId: string
  /** Required when the class has picture codes on: exactly 4 animal ids. */
  pictureCode?: AnimalId[]
}

export interface PickStudentResponse {
  session: StudentSession
}

/** "Không phải em" / "Đổi bạn": ends the student session (cookie cleared). */
export interface LogoutResponse {
  ok: true
}

export const MAX_EMAIL_LENGTH = 200

export function readStudentSession(v: unknown, path = 'session'): StudentSession {
  const o = rec(v, path)
  return {
    studentId: id(o.studentId, at(path, 'studentId')),
    classId: id(o.classId, at(path, 'classId')),
    className: str(o.className, at(path, 'className'), MAX_CLASS_NAME_LENGTH),
    displayName: str(o.displayName, at(path, 'displayName'), MAX_NAME_LENGTH),
    animal: oneOf(o.animal, at(path, 'animal'), ANIMAL_IDS),
    color: oneOf(o.color, at(path, 'color'), COLOR_IDS),
  }
}

export const parseTeacherMe = (d: unknown): Parsed<TeacherMe> =>
  run(() => {
    const o = rec(d, 'body')
    const email = str(o.email, 'email', MAX_EMAIL_LENGTH)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad('email', 'expected an email address')
    return {
      email,
      displayName: str(o.displayName, 'displayName', MAX_NAME_LENGTH),
      school: str(o.school, 'school', 120, 0),
    }
  })

export const parseStudentSession = (d: unknown): Parsed<StudentSession> =>
  run(() => readStudentSession(d))

export const parseJoinClassRequest = (d: unknown): Parsed<JoinClassRequest> =>
  run(() => ({ code: str(rec(d, 'body').code, 'code', 12) }))

export const parseJoinClassResponse = (d: unknown): Parsed<JoinClassResponse> =>
  run(() => {
    const o = rec(d, 'body')
    const c = readClassSummaryLite(o.class)
    return {
      class: c,
      roster: arr(o.roster, 'roster', 200).map((s, i) => readStudentRef(s, `roster[${i}]`)),
      pictureCodeRequired: bool(o.pictureCodeRequired, 'pictureCodeRequired'),
    }
  })

function readClassSummaryLite(v: unknown): JoinClassResponse['class'] {
  const o = rec(v, 'class')
  return {
    id: id(o.id, 'class.id'),
    name: str(o.name, 'class.name', MAX_CLASS_NAME_LENGTH),
    grade: oneOf(o.grade, 'class.grade', [1, 2, 3] as const),
  }
}

export const parsePickStudentRequest = (d: unknown): Parsed<PickStudentRequest> =>
  run(() => {
    const o = rec(d, 'body')
    const out: PickStudentRequest = {
      code: str(o.code, 'code', 12),
      studentId: id(o.studentId, 'studentId'),
    }
    const code = opt(o, 'pictureCode', (v, p) => {
      const a = arr(v, p, PICTURE_CODE_LENGTH)
      if (a.length !== PICTURE_CODE_LENGTH)
        return bad(p, `expected exactly ${PICTURE_CODE_LENGTH} animals`)
      return a.map((x, i) => oneOf(x, `${p}[${i}]`, ANIMAL_IDS))
    })
    if (code !== undefined) out.pictureCode = code
    return out
  })

export const parsePickStudentResponse = (d: unknown): Parsed<PickStudentResponse> =>
  run(() => ({ session: readStudentSession(rec(d, 'body').session, 'session') }))

export const parseLogoutResponse = (d: unknown): Parsed<LogoutResponse> =>
  run(() => (rec(d, 'body').ok === true ? { ok: true as const } : bad('ok', 'expected true')))
