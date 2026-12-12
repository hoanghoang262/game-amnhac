import { isStickerId, STICKER_IDS, type StickerId } from './catalogue'
import { type Grade, readStudentRef, type StudentRef } from './classroom'
import { MAX_TITLE_LENGTH, parseStoredPage, type StoredPage } from './page'
import { isLevelId, type LevelId } from './primitives'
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

/** Assignment module: templates, assignments, submissions, grading, student-facing cards. */

export const TEMPLATE_IDS = [
  'sang-tac',
  'ghep-khuong',
  'chep-lai',
  'choi-theo',
  'xep-cau',
  'hat-mau',
] as const
export type TemplateId = (typeof TEMPLATE_IDS)[number]

export interface TemplateInfo {
  label: string
  /** Grades the template is meant for (platform-design §4). */
  grades: readonly Grade[]
}

export const TEMPLATES: Record<TemplateId, TemplateInfo> = {
  'sang-tac': { label: 'Sáng tác tự do', grades: [1, 2, 3] },
  'ghep-khuong': { label: 'Ghép đúng khuông nhạc', grades: [2, 3] },
  'chep-lai': { label: 'Chép lại câu nhạc', grades: [2, 3] },
  'choi-theo': { label: 'Chơi theo bài hát', grades: [1, 2, 3] },
  'xep-cau': { label: 'Xếp câu nhạc', grades: [1, 2, 3] },
  'hat-mau': { label: 'Hạt màu', grades: [1] },
}

export const isTemplateId = (v: unknown): v is TemplateId =>
  (TEMPLATE_IDS as readonly unknown[]).includes(v)

/** The level of a new assignment defaults to the class grade. */
export const defaultLevelForGrade = (grade: Grade): LevelId => grade

export type Stars = 1 | 2 | 3
export const STARS: readonly Stars[] = [1, 2, 3]

export type SubmissionStatus = 'chua-lam' | 'da-nop' | 'da-xem'
export const SUBMISSION_STATUSES: readonly SubmissionStatus[] = ['chua-lam', 'da-nop', 'da-xem']

export type AssignmentContent =
  | { kind: 'blank' }
  | { kind: 'page'; page: StoredPage }
  | { kind: 'song'; songId: string }

export interface AssignmentCounts {
  submitted: number
  graded: number
  total: number
}

export interface Assignment {
  id: string
  classId: string
  title: string
  template: TemplateId
  content: AssignmentContent
  level: LevelId
  /** Drafts (`published: false`) are invisible to students. */
  published: boolean
  /** Deadline, or null for none. */
  dueAt: string | null
  createdAt: string
  counts: AssignmentCounts
}

export interface CreateAssignmentRequest {
  classId: string
  title: string
  template: TemplateId
  content: AssignmentContent
  /** Defaults to the class grade when omitted. */
  level?: LevelId
  dueAt: string | null
  published: boolean
}

export interface UpdateAssignmentRequest {
  title?: string
  content?: AssignmentContent
  level?: LevelId
  dueAt?: string | null
  published?: boolean
}

/** A finished piece of work. A student who has not handed in has no Submission (see `SubmissionRow`). */
export interface Submission {
  id: string
  assignmentId: string
  studentId: string
  page: StoredPage
  submittedAt: string
  /** System suggestion; shown only as a label, never auto-saved as `stars` (design §10). */
  suggestedStars?: Stars
  stars?: Stars
  comment?: string
  sticker?: StickerId
  /** 'da-nop' until the teacher grades or marks it seen, then 'da-xem'. */
  status: Exclude<SubmissionStatus, 'chua-lam'>
}

/** One line of the teacher's inbox: every student of the class, with their work if any. */
export interface SubmissionRow {
  student: StudentRef
  status: SubmissionStatus
  submission?: Submission
}

/** Student-facing view of a submission: never carries the system's `suggestedStars`. */
export type StudentSubmission = Omit<Submission, 'suggestedStars'>

export interface SubmissionRowList {
  rows: SubmissionRow[]
}

/** All fields optional: an empty request just marks the work as seen (status becomes 'da-xem'). */
export interface GradeRequest {
  stars?: Stars
  comment?: string
  sticker?: StickerId
}

export const MAX_COMMENT_LENGTH = 500

/** "Bài cô giao" card on the student home. Stars become a picture on screen, never a number. */
export interface StudentAssignmentCard {
  assignmentId: string
  title: string
  template: TemplateId
  dueAt: string | null
  status: SubmissionStatus
  stars?: Stars
  sticker?: StickerId
  hasComment: boolean
}

/** Everything the student shell needs to open one assignment. */
export interface StudentAssignmentDetail {
  card: StudentAssignmentCard
  content: AssignmentContent
  level: LevelId
  comment?: string
  /** The student's own handed-in page, if any (they may resubmit until graded). */
  submission?: StudentSubmission
}

export interface SubmitRequest {
  page: StoredPage
}

/** Derived display phase of an assignment; `nowIso` is passed in because this package has no clock. */
export type AssignmentPhase = 'nhap' | 'mo' | 'het-han'
export function assignmentPhase(
  a: Pick<Assignment, 'published' | 'dueAt'>,
  nowIso: string,
): AssignmentPhase {
  if (!a.published) return 'nhap'
  // Same-offset ISO strings sort chronologically; the API always writes UTC `Z` timestamps.
  return a.dueAt !== null && a.dueAt < nowIso ? 'het-han' : 'mo'
}

// ---------- readers ----------

export function readPage(v: unknown, path: string): StoredPage {
  const r = parseStoredPage(v)
  if (!r.ok) return bad(path, r.error)
  return v as StoredPage
}

const stars = (v: unknown, p: string): Stars => oneOf(v, p, STARS)
const level = (v: unknown, p: string): LevelId =>
  isLevelId(v) ? v : bad(p, 'expected level 1|2|3')
const dueAt = (v: unknown, p: string): string | null => (v === null ? null : iso(v, p))
const title = (v: unknown, p: string) => str(v, p, MAX_TITLE_LENGTH)

export function readContent(v: unknown, path: string): AssignmentContent {
  const o = rec(v, path)
  switch (o.kind) {
    case 'blank':
      return { kind: 'blank' }
    case 'page':
      return { kind: 'page', page: readPage(o.page, at(path, 'page')) }
    case 'song':
      return { kind: 'song', songId: id(o.songId, at(path, 'songId')) }
    default:
      return bad(at(path, 'kind'), 'expected blank|page|song')
  }
}

function readCounts(v: unknown, path: string): AssignmentCounts {
  const o = rec(v, path)
  const c = {
    submitted: int(o.submitted, at(path, 'submitted'), 0, 1000),
    graded: int(o.graded, at(path, 'graded'), 0, 1000),
    total: int(o.total, at(path, 'total'), 0, 1000),
  }
  if (c.graded > c.submitted || c.submitted > c.total)
    return bad(path, 'need graded <= submitted <= total')
  return c
}

export function readAssignment(v: unknown, path = 'assignment'): Assignment {
  const o = rec(v, path)
  return {
    id: id(o.id, at(path, 'id')),
    classId: id(o.classId, at(path, 'classId')),
    title: title(o.title, at(path, 'title')),
    template: oneOf(o.template, at(path, 'template'), TEMPLATE_IDS),
    content: readContent(o.content, at(path, 'content')),
    level: level(o.level, at(path, 'level')),
    published: bool(o.published, at(path, 'published')),
    dueAt: dueAt(o.dueAt, at(path, 'dueAt')),
    createdAt: iso(o.createdAt, at(path, 'createdAt')),
    counts: readCounts(o.counts, at(path, 'counts')),
  }
}

const sticker = (v: unknown, p: string): StickerId =>
  isStickerId(v) ? v : bad(p, `expected one of ${STICKER_IDS.join('|')}`)

export function readSubmission(v: unknown, path = 'submission'): Submission {
  const o = rec(v, path)
  const out: Submission = {
    id: id(o.id, at(path, 'id')),
    assignmentId: id(o.assignmentId, at(path, 'assignmentId')),
    studentId: id(o.studentId, at(path, 'studentId')),
    page: readPage(o.page, at(path, 'page')),
    submittedAt: iso(o.submittedAt, at(path, 'submittedAt')),
    status: oneOf(o.status, at(path, 'status'), ['da-nop', 'da-xem'] as const),
  }
  const sug = opt(o, 'suggestedStars', stars, `${path}.`)
  const st = opt(o, 'stars', stars, `${path}.`)
  const comment = opt(o, 'comment', (x, p) => str(x, p, MAX_COMMENT_LENGTH, 0), `${path}.`)
  const stk = opt(o, 'sticker', sticker, `${path}.`)
  if (sug !== undefined) out.suggestedStars = sug
  if (st !== undefined) out.stars = st
  if (comment !== undefined) out.comment = comment
  if (stk !== undefined) out.sticker = stk
  return out
}

/** Same as `readSubmission` but drops `suggestedStars`. */
export function readStudentSubmission(v: unknown, path = 'submission'): StudentSubmission {
  const { suggestedStars: _drop, ...rest } = readSubmission(v, path)
  return rest
}

export function readCard(v: unknown, path = 'card'): StudentAssignmentCard {
  const o = rec(v, path)
  const out: StudentAssignmentCard = {
    assignmentId: id(o.assignmentId, at(path, 'assignmentId')),
    title: title(o.title, at(path, 'title')),
    template: oneOf(o.template, at(path, 'template'), TEMPLATE_IDS),
    dueAt: dueAt(o.dueAt, at(path, 'dueAt')),
    status: oneOf(o.status, at(path, 'status'), SUBMISSION_STATUSES),
    hasComment: bool(o.hasComment, at(path, 'hasComment')),
  }
  const st = opt(o, 'stars', stars, `${path}.`)
  const stk = opt(o, 'sticker', sticker, `${path}.`)
  if (st !== undefined) out.stars = st
  if (stk !== undefined) out.sticker = stk
  return out
}

export const parseAssignment = (d: unknown): Parsed<Assignment> => run(() => readAssignment(d))
export const parseSubmission = (d: unknown): Parsed<Submission> => run(() => readSubmission(d))
export const parseAssignmentContent = (d: unknown): Parsed<AssignmentContent> =>
  run(() => readContent(d, 'content'))
export const parseStudentAssignmentCard = (d: unknown): Parsed<StudentAssignmentCard> =>
  run(() => readCard(d))

export const parseCreateAssignmentRequest = (d: unknown): Parsed<CreateAssignmentRequest> =>
  run(() => {
    const o = rec(d, 'body')
    const out: CreateAssignmentRequest = {
      classId: id(o.classId, 'classId'),
      title: title(o.title, 'title'),
      template: oneOf(o.template, 'template', TEMPLATE_IDS),
      content: readContent(o.content, 'content'),
      dueAt: dueAt(o.dueAt, 'dueAt'),
      published: bool(o.published, 'published'),
    }
    const lv = opt(o, 'level', level)
    if (lv !== undefined) out.level = lv
    return out
  })

export const parseUpdateAssignmentRequest = (d: unknown): Parsed<UpdateAssignmentRequest> =>
  run(() => {
    const o = rec(d, 'body')
    const out: UpdateAssignmentRequest = {}
    const t = opt(o, 'title', title)
    const c = opt(o, 'content', readContent)
    const lv = opt(o, 'level', level)
    const due = opt(o, 'dueAt', dueAt)
    const pub = opt(o, 'published', bool)
    if (t !== undefined) out.title = t
    if (c !== undefined) out.content = c
    if (lv !== undefined) out.level = lv
    if (due !== undefined) out.dueAt = due
    if (pub !== undefined) out.published = pub
    return out
  })

export const parseGradeRequest = (d: unknown): Parsed<GradeRequest> =>
  run(() => {
    const o = rec(d, 'body')
    const out: GradeRequest = {}
    const st = opt(o, 'stars', stars)
    const c = opt(o, 'comment', (x, p) => str(x, p, MAX_COMMENT_LENGTH, 0))
    const stk = opt(o, 'sticker', sticker)
    if (st !== undefined) out.stars = st
    if (c !== undefined) out.comment = c
    if (stk !== undefined) out.sticker = stk
    return out
  })

export const parseSubmitRequest = (d: unknown): Parsed<SubmitRequest> =>
  run(() => ({ page: readPage(rec(d, 'body').page, 'page') }))

export const parseSubmissionRow = (d: unknown): Parsed<SubmissionRow> =>
  run(() => readRow(d, 'row'))

function readRow(v: unknown, path: string): SubmissionRow {
  const o = rec(v, path)
  const status = oneOf(o.status, at(path, 'status'), SUBMISSION_STATUSES)
  const row: SubmissionRow = { student: readStudentRef(o.student, at(path, 'student')), status }
  if (o.submission !== undefined)
    row.submission = readSubmission(o.submission, at(path, 'submission'))
  if ((status === 'chua-lam') === (row.submission !== undefined)) {
    return bad(path, 'submission must be present exactly when status is not chua-lam')
  }
  return row
}

export const parseSubmissionRowList = (d: unknown): Parsed<SubmissionRowList> =>
  run(() => ({
    rows: arr(rec(d, 'body').rows, 'rows', 200).map((r, i) => readRow(r, `rows[${i}]`)),
  }))

/** Reader for the student's own submission (no `suggestedStars`), used by `hsSubmit`. */
export const parseStudentSubmission = (d: unknown): Parsed<StudentSubmission> =>
  run(() => readStudentSubmission(d))

export const parseStudentAssignmentDetail = (d: unknown): Parsed<StudentAssignmentDetail> =>
  run(() => {
    const o = rec(d, 'body')
    const out: StudentAssignmentDetail = {
      card: readCard(o.card, 'card'),
      content: readContent(o.content, 'content'),
      level: level(o.level, 'level'),
    }
    const c = opt(o, 'comment', (x, p) => str(x, p, MAX_COMMENT_LENGTH, 0))
    if (c !== undefined) out.comment = c
    if (o.submission !== undefined)
      out.submission = readStudentSubmission(o.submission, 'submission')
    return out
  })
