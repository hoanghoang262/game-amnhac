import {
  type Assignment,
  type CreateAssignmentRequest,
  type GradeRequest,
  readAssignment,
  readCard,
  type StudentAssignmentCard,
  type StudentAssignmentDetail,
  type StudentSubmission,
  type Submission,
  type SubmissionRowList,
  type SubmitRequest,
  type UpdateAssignmentRequest,
} from './assignment'
import type {
  ClassDetail,
  ClassSummary,
  CreateClassRequest,
  PasteRosterRequest,
  PasteRosterResponse,
  PictureCodeResponse,
  Student,
  UpdateClassRequest,
  UpdateStudentRequest,
} from './classroom'
import { readClassSummary } from './classroom'
import type {
  JoinClassRequest,
  JoinClassResponse,
  LogoutResponse,
  PickStudentRequest,
  PickStudentResponse,
  StudentSession,
  TeacherMe,
} from './identity'
import { type Lesson, type LessonInput, readLesson } from './lesson'
import {
  type LiveCommand,
  type LiveEvent,
  type LiveSession,
  parseStudentLiveView,
  type StartLiveRequest,
  type StudentLiveView,
} from './live'
import { readSong, type SongSummary } from './song'
import { arr, bad, oneOf, type Parsed, rec, run, str } from './validate'

/** HTTP surface: route patterns, error shape, list wrappers, and the `VonhacApi` interface. */

// ---------- paths ----------

export const DOODLE_PATH = '/api/doodle'

/** Patterns (Hono-style `:param`) of every route. Build concrete URLs with `routePath`. */
export const ROUTES = {
  gv: {
    me: '/api/gv/me',
    classes: '/api/gv/classes',
    class: '/api/gv/classes/:classId',
    roster: '/api/gv/classes/:classId/roster',
    student: '/api/gv/classes/:classId/students/:studentId',
    pictureCode: '/api/gv/classes/:classId/students/:studentId/picture-code',
    assignments: '/api/gv/assignments',
    assignment: '/api/gv/assignments/:assignmentId',
    submissions: '/api/gv/assignments/:assignmentId/submissions',
    grade: '/api/gv/submissions/:submissionId/grade',
    lessons: '/api/gv/lessons',
    lesson: '/api/gv/lessons/:lessonId',
    startLive: '/api/gv/lessons/:lessonId/live',
    live: '/api/gv/live/:liveId',
    liveCommand: '/api/gv/live/:liveId/command',
    songs: '/api/gv/songs',
  },
  hs: {
    join: '/api/hs/join',
    pick: '/api/hs/pick',
    me: '/api/hs/me',
    logout: '/api/hs/logout',
    assignments: '/api/hs/assignments',
    assignment: '/api/hs/assignments/:assignmentId',
    submit: '/api/hs/assignments/:assignmentId/submission',
    live: '/api/hs/live',
  },
  live: {
    /** SSE for the TV page; public, addressed by the TV code. First event is a `state` snapshot. */
    tv: '/api/live/tv/:tvCode/events',
    /** SSE for the signed-in student's class (lock overlay, "Cô đang gọi"). Needs the student cookie. */
    hs: '/api/live/hs/events',
  },
} as const

/** Fill `:param` segments. Values are URI-encoded. Throws nothing: a missing param is left as-is. */
export function routePath(pattern: string, params: Record<string, string> = {}): string {
  return pattern.replace(/:([A-Za-z]+)/g, (m, k: string) => {
    const v = params[k]
    return v === undefined ? m : encodeURIComponent(v)
  })
}

// ---------- errors ----------

export const API_ERROR_CODES = [
  'invalid-request',
  'unauthenticated',
  'forbidden',
  'not-found',
  'conflict',
  'class-code-unknown',
  'bad-picture-code',
  'class-full',
  'assignment-closed',
  'session-ended',
  'rate-limited',
  'internal',
] as const
export type ApiErrorCode = (typeof API_ERROR_CODES)[number]

/** HTTP status each code is sent with. */
export const API_ERROR_STATUS: Record<ApiErrorCode, number> = {
  'invalid-request': 400,
  unauthenticated: 401,
  forbidden: 403,
  'not-found': 404,
  conflict: 409,
  'class-code-unknown': 404,
  'bad-picture-code': 401,
  'class-full': 409,
  'assignment-closed': 409,
  'session-ended': 409,
  'rate-limited': 429,
  internal: 500,
}

/** Body of every non-2xx response: `{ error: { code, message } }`. `message` is for developers, not children. */
export interface ApiError {
  error: { code: ApiErrorCode; message: string }
}

export const apiError = (code: ApiErrorCode, message: string): ApiError => ({
  error: { code, message },
})

export const parseApiError = (d: unknown): Parsed<ApiError> =>
  run(() => {
    const e = rec(rec(d, 'body').error, 'error')
    return {
      error: {
        code: oneOf(e.code, 'error.code', API_ERROR_CODES),
        message: str(e.message, 'error.message', 500, 0),
      },
    }
  })

/** Thrown by adapters (mock or http) so callers handle one error type. */
export class ApiCallError extends Error {
  readonly code: ApiErrorCode
  constructor(code: ApiErrorCode, message: string) {
    super(message)
    this.name = 'ApiCallError'
    this.code = code
  }
}

// ---------- list wrappers ----------

export interface ClassList {
  classes: ClassSummary[]
}
export interface AssignmentList {
  assignments: Assignment[]
}
export interface LessonList {
  lessons: Lesson[]
}
export interface SongList {
  songs: SongSummary[]
}
export interface StudentAssignmentList {
  assignments: StudentAssignmentCard[]
}
/** `live` is null when the class has no running lesson. */
export interface StudentLiveResponse {
  live: StudentLiveView | null
}

/** Parser for `{ [key]: T[] }` wrappers, matching the list interfaces above. */
const list =
  <K extends string, T>(key: K, max: number, read: (v: unknown, p: string) => T) =>
  (d: unknown): Parsed<{ [P in K]: T[] }> =>
    run(
      () =>
        ({
          [key]: arr(rec(d, 'body')[key], key, max).map((x, i) => read(x, `${key}[${i}]`)),
        }) as { [P in K]: T[] },
    )

export const parseClassList = list('classes', 100, readClassSummary)
export const parseAssignmentList = list('assignments', 500, readAssignment)
export const parseLessonList = list('lessons', 500, readLesson)
export const parseSongList = list('songs', 1000, readSong)
export const parseStudentAssignmentList = list('assignments', 200, readCard)

export const parseStudentLiveResponse = (d: unknown): Parsed<StudentLiveResponse> =>
  run(() => {
    const live = rec(d, 'body').live
    if (live === null) return { live: null }
    const p = parseStudentLiveView(live)
    return p.ok ? { live: p.value } : bad('live', p.error)
  })

// ---------- the interface ----------

export type Unsubscribe = () => void

/**
 * Connection report of a live stream: `closed` means the server refused or ended it for good (for
 * example an unknown TV code, which answers 404, or a finished lesson); the browser will not retry.
 * Temporary drops are not reported: the stream reconnects by itself and starts with a new snapshot.
 */
export type StreamStatus = 'open' | 'closed'

/**
 * One method per endpoint. Implemented by the web `mock` adapter, the web `http` adapter (fetch +
 * EventSource) and, route by route, by apps/api. Failures reject with `ApiCallError`.
 */
export interface VonhacApi {
  health(): Promise<{ status: 'ok'; service: 'vonhac-api' }>

  // teacher (/api/gv/*, behind Cloudflare Access)
  gvMe(): Promise<TeacherMe>
  gvListClasses(): Promise<ClassList>
  gvCreateClass(req: CreateClassRequest): Promise<ClassSummary>
  gvGetClass(classId: string): Promise<ClassDetail>
  gvUpdateClass(classId: string, req: UpdateClassRequest): Promise<ClassSummary>
  /** End-of-year deletion: removes the class, its students and their submissions. */
  gvDeleteClass(classId: string): Promise<void>
  gvPasteRoster(classId: string, req: PasteRosterRequest): Promise<PasteRosterResponse>
  gvUpdateStudent(classId: string, studentId: string, req: UpdateStudentRequest): Promise<Student>
  gvRemoveStudent(classId: string, studentId: string): Promise<void>
  /** Issue or reset the picture code; returned once, only a hash is stored. */
  gvIssuePictureCode(classId: string, studentId: string): Promise<PictureCodeResponse>
  gvClearPictureCode(classId: string, studentId: string): Promise<void>
  gvListAssignments(classId?: string): Promise<AssignmentList>
  gvCreateAssignment(req: CreateAssignmentRequest): Promise<Assignment>
  gvGetAssignment(assignmentId: string): Promise<Assignment>
  gvUpdateAssignment(assignmentId: string, req: UpdateAssignmentRequest): Promise<Assignment>
  gvDeleteAssignment(assignmentId: string): Promise<void>
  gvListSubmissions(assignmentId: string): Promise<SubmissionRowList>
  gvGradeSubmission(submissionId: string, req: GradeRequest): Promise<Submission>
  gvListLessons(): Promise<LessonList>
  gvCreateLesson(req: LessonInput): Promise<Lesson>
  gvGetLesson(lessonId: string): Promise<Lesson>
  gvUpdateLesson(lessonId: string, req: LessonInput): Promise<Lesson>
  gvDeleteLesson(lessonId: string): Promise<void>
  gvStartLive(lessonId: string, req: StartLiveRequest): Promise<LiveSession>
  gvGetLive(liveId: string): Promise<LiveSession>
  gvLiveCommand(liveId: string, cmd: LiveCommand): Promise<LiveSession>
  gvListSongs(): Promise<SongList>

  // student (/api/hs/*, signed cookie)
  hsJoin(req: JoinClassRequest): Promise<JoinClassResponse>
  hsPick(req: PickStudentRequest): Promise<PickStudentResponse>
  hsMe(): Promise<StudentSession>
  hsLogout(): Promise<LogoutResponse>
  hsListAssignments(): Promise<StudentAssignmentList>
  hsGetAssignment(assignmentId: string): Promise<StudentAssignmentDetail>
  hsSubmit(assignmentId: string, req: SubmitRequest): Promise<StudentSubmission>
  hsLive(): Promise<StudentLiveResponse>

  // live SSE (/api/live/*); the handler gets a `state` snapshot first, then deltas
  subscribeTv(
    tvCode: string,
    onEvent: (e: LiveEvent) => void,
    onStatus?: (s: StreamStatus) => void,
  ): Unsubscribe
  subscribeStudentLive(
    onEvent: (e: LiveEvent) => void,
    onStatus?: (s: StreamStatus) => void,
  ): Unsubscribe
}
