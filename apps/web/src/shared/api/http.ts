import {
  ApiCallError,
  type ApiErrorCode,
  HEALTH_PATH,
  type LiveEvent,
  type Parsed,
  parseApiError,
  parseAssignment,
  parseAssignmentList,
  parseClassDetail,
  parseClassList,
  parseClassSummary,
  parseJoinClassResponse,
  parseLesson,
  parseLessonList,
  parseLiveEvent,
  parseLiveSession,
  parseLogoutResponse,
  parsePasteRosterResponse,
  parsePickStudentResponse,
  parsePictureCodeResponse,
  parseSongList,
  parseStudent,
  parseStudentAssignmentDetail,
  parseStudentAssignmentList,
  parseStudentLiveResponse,
  parseStudentSession,
  parseStudentSubmission,
  parseSubmission,
  parseSubmissionRowList,
  parseTeacherMe,
  ROUTES,
  routePath,
  type StreamStatus,
  type VonhacApi,
} from '@vonhac/contracts'

/** An `ApiCallError` that also remembers the HTTP status (501 = the server does not have that route yet). */
export class HttpCallError extends ApiCallError {
  readonly status: number
  constructor(code: ApiErrorCode, message: string, status: number) {
    super(code, message)
    this.status = status
  }
}

/** The HTTP status behind an error, or null (network failure, mock, unrelated error). */
export const httpStatus = (e: unknown): number | null =>
  e instanceof HttpCallError ? e.status : null

/** Fired on `window` when a teacher call is answered "not signed in" (the Access session expired). */
export const SESSION_EXPIRED_EVENT = 'vonhac:session-expired'

/** Message of the error thrown when the network itself fails (no response at all). */
export const NETWORK_ERROR_MESSAGE = 'network'

export interface HttpOptions {
  fetch?: typeof fetch
  EventSource?: typeof EventSource
}

type Parser<T> = (d: unknown) => Parsed<T>

/**
 * `VonhacApi` over HTTP (fetch + EventSource). Teacher calls carry the Cloudflare Access cookie and
 * student calls the session cookie, both through `credentials: 'include'`. Every response is
 * checked with the contract parser; every failure rejects with `ApiCallError`.
 */
export function createHttpApi(base = '', options: HttpOptions = {}): VonhacApi {
  const doFetch = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const ES = options.EventSource ?? (typeof EventSource === 'undefined' ? undefined : EventSource)
  const root = base.replace(/\/+$/, '')

  async function call<T>(
    method: string,
    path: string,
    parse: Parser<T> | null,
    body?: unknown,
  ): Promise<T> {
    let res: Response
    try {
      res = await doFetch(`${root}${path}`, {
        method,
        credentials: 'include',
        // An expired Cloudflare Access session answers with a redirect to the login page; do not follow it.
        redirect: 'manual',
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new ApiCallError('internal', NETWORK_ERROR_MESSAGE)
    }
    if (res.type === 'opaqueredirect') {
      if (path.startsWith('/api/gv') && typeof window !== 'undefined')
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      throw new HttpCallError('unauthenticated', 'redirected to login', 401)
    }
    if (!res.ok) {
      let data: unknown = null
      try {
        data = await res.json()
      } catch {
        // not JSON: fall through to a generic error
      }
      const e = parseApiError(data)
      const code = e.ok ? e.value.error.code : statusToCode(res.status)
      if (code === 'unauthenticated' && path.startsWith('/api/gv') && typeof window !== 'undefined')
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
      throw new HttpCallError(code, e.ok ? e.value.error.message : `HTTP ${res.status}`, res.status)
    }
    if (parse === null) return undefined as T
    let data: unknown
    try {
      data = await res.json()
    } catch {
      throw new ApiCallError('internal', 'response is not JSON')
    }
    const p = parse(data)
    if (!p.ok) throw new ApiCallError('internal', `bad response: ${p.error}`)
    return p.value
  }

  function stream(
    path: string,
    onEvent: (e: LiveEvent) => void,
    onStatus?: (s: StreamStatus) => void,
  ): () => void {
    if (!ES) return () => {}
    const es = new ES(`${root}${path}`, { withCredentials: true })
    es.onopen = () => onStatus?.('open')
    es.onmessage = (m) => {
      let data: unknown
      try {
        data = JSON.parse(String(m.data))
      } catch {
        return
      }
      const p = parseLiveEvent(data)
      if (!p.ok) return
      onEvent(p.value)
      // The server closes the stream after `ended`; closing here stops the browser from reconnecting.
      if (p.value.type === 'ended') es.close()
    }
    // A temporary drop reconnects by itself (the next event is a fresh `state` snapshot). A CLOSED
    // stream was refused for good (404 unknown TV code, no lesson): tell the caller.
    es.onerror = () => {
      if (es.readyState === 2) onStatus?.('closed')
    }
    return () => es.close()
  }

  const p = routePath
  const gv = ROUTES.gv
  const hs = ROUTES.hs
  return {
    health: () =>
      call('GET', HEALTH_PATH, (d) =>
        typeof d === 'object' && d !== null && (d as { status?: unknown }).status === 'ok'
          ? { ok: true, value: { status: 'ok', service: 'vonhac-api' } }
          : { ok: false, error: 'bad health response' },
      ),

    gvMe: () => call('GET', gv.me, parseTeacherMe),
    gvListClasses: () => call('GET', gv.classes, parseClassList),
    gvCreateClass: (req) => call('POST', gv.classes, parseClassSummary, req),
    gvGetClass: (classId) => call('GET', p(gv.class, { classId }), parseClassDetail),
    gvUpdateClass: (classId, req) =>
      call('PATCH', p(gv.class, { classId }), parseClassSummary, req),
    gvDeleteClass: (classId) => call('DELETE', p(gv.class, { classId }), null),
    gvPasteRoster: (classId, req) =>
      call('POST', p(gv.roster, { classId }), parsePasteRosterResponse, req),
    gvUpdateStudent: (classId, studentId, req) =>
      call('PATCH', p(gv.student, { classId, studentId }), parseStudent, req),
    gvRemoveStudent: (classId, studentId) =>
      call('DELETE', p(gv.student, { classId, studentId }), null),
    gvIssuePictureCode: (classId, studentId) =>
      call('POST', p(gv.pictureCode, { classId, studentId }), parsePictureCodeResponse),
    gvClearPictureCode: (classId, studentId) =>
      call('DELETE', p(gv.pictureCode, { classId, studentId }), null),
    gvListAssignments: (classId) =>
      call(
        'GET',
        classId ? `${gv.assignments}?classId=${encodeURIComponent(classId)}` : gv.assignments,
        parseAssignmentList,
      ),
    gvCreateAssignment: (req) => call('POST', gv.assignments, parseAssignment, req),
    gvGetAssignment: (assignmentId) =>
      call('GET', p(gv.assignment, { assignmentId }), parseAssignment),
    gvUpdateAssignment: (assignmentId, req) =>
      call('PATCH', p(gv.assignment, { assignmentId }), parseAssignment, req),
    gvDeleteAssignment: (assignmentId) => call('DELETE', p(gv.assignment, { assignmentId }), null),
    gvListSubmissions: (assignmentId) =>
      call('GET', p(gv.submissions, { assignmentId }), parseSubmissionRowList),
    gvGradeSubmission: (submissionId, req) =>
      call('POST', p(gv.grade, { submissionId }), parseSubmission, req),
    gvListLessons: () => call('GET', gv.lessons, parseLessonList),
    gvCreateLesson: (req) => call('POST', gv.lessons, parseLesson, req),
    gvGetLesson: (lessonId) => call('GET', p(gv.lesson, { lessonId }), parseLesson),
    gvUpdateLesson: (lessonId, req) => call('PUT', p(gv.lesson, { lessonId }), parseLesson, req),
    gvDeleteLesson: (lessonId) => call('DELETE', p(gv.lesson, { lessonId }), null),
    gvStartLive: (lessonId, req) =>
      call('POST', p(gv.startLive, { lessonId }), parseLiveSession, req),
    gvGetLive: (liveId) => call('GET', p(gv.live, { liveId }), parseLiveSession),
    gvLiveCommand: (liveId, cmd) =>
      call('POST', p(gv.liveCommand, { liveId }), parseLiveSession, cmd),
    gvListSongs: () => call('GET', gv.songs, parseSongList),

    hsJoin: (req) => call('POST', hs.join, parseJoinClassResponse, req),
    hsPick: (req) => call('POST', hs.pick, parsePickStudentResponse, req),
    hsMe: () => call('GET', hs.me, parseStudentSession),
    hsLogout: () => call('POST', hs.logout, parseLogoutResponse),
    hsListAssignments: () => call('GET', hs.assignments, parseStudentAssignmentList),
    hsGetAssignment: (assignmentId) =>
      call('GET', p(hs.assignment, { assignmentId }), parseStudentAssignmentDetail),
    hsSubmit: (assignmentId, req) =>
      call('PUT', p(hs.submit, { assignmentId }), parseStudentSubmission, req),
    hsLive: () => call('GET', hs.live, parseStudentLiveResponse),

    subscribeTv: (tvCode, onEvent, onStatus) =>
      stream(p(ROUTES.live.tv, { tvCode }), onEvent, onStatus),
    subscribeStudentLive: (onEvent, onStatus) => stream(ROUTES.live.hs, onEvent, onStatus),
  }
}

function statusToCode(status: number): ApiErrorCode {
  if (status === 400) return 'invalid-request'
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not-found'
  if (status === 409) return 'conflict'
  if (status === 429) return 'rate-limited'
  return 'internal'
}
