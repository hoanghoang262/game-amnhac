import {
  ANIMAL_IDS,
  type AnimalId,
  ApiCallError,
  type ApiErrorCode,
  type Assignment,
  allocateAvatars,
  applyCommand,
  assignmentPhase,
  type ClassDetail,
  type ClassSummary,
  type ColorId,
  defaultLevelForGrade,
  emptyScores,
  type Grade,
  type JoinClassResponse,
  type Lesson,
  type LessonInput,
  type LiveCommand,
  type LiveEvent,
  type LiveSession,
  MAX_CLASS_SIZE,
  type Parsed,
  type PasteRosterResponse,
  type PickStudentResponse,
  parseCreateAssignmentRequest,
  parseCreateClassRequest,
  parseGradeRequest,
  parseJoinClassRequest,
  parseLessonInput,
  parsePasteRosterRequest,
  parsePickStudentRequest,
  parseStartLiveRequest,
  parseSubmitRequest,
  parseUpdateAssignmentRequest,
  parseUpdateClassRequest,
  parseUpdateStudentRequest,
  planRoster,
  rosterNames,
  type Spotlight,
  type StreamStatus,
  type Student,
  type StudentAssignmentCard,
  type StudentAssignmentDetail,
  type StudentLiveResponse,
  type StudentRef,
  type StudentSession,
  type StudentSubmission,
  type Submission,
  type SubmissionRow,
  toPublicSession,
  type Unsubscribe,
  type VonhacApi,
} from '@vonhac/contracts'
import {
  SEED_ASSIGNMENTS,
  SEED_CLASSES,
  SEED_LESSON_STEPS,
  SEED_SONGS,
  SEED_SUBMISSIONS,
  SEED_TEACHER,
  seedPage,
} from './seed'

/**
 * In-memory implementation of `VonhacApi` with deterministic seed data. It follows the contract
 * (validation through the contract parsers, error codes, live events through the shared reducers),
 * so the web shells run and are tested without the server.
 */

export interface MockOptions {
  /** UTC ISO timestamp "now" (injectable for tests). */
  now?: () => string
  /** Remembers the signed-in student between page loads (the real API uses a cookie). */
  sessionStore?: { get(): string | null; set(studentId: string | null): void }
  /** Artificial latency in ms for every call (0 by default). */
  latencyMs?: number
  /** Start with no data at all (no classes, lessons, assignments). */
  empty?: boolean
}

/** Test and demo helpers that only exist on the mock. */
export interface MockHooks {
  /** Start the seeded lesson for the first class. The TV code can be chosen (default: generated). */
  startDemoLive(tvCode?: string): LiveSession
  /** Send a teacher command to the running demo lesson (what the future control panel does). */
  command(cmd: LiveCommand): LiveSession
  /** The next live event reaches every stream with a gap in `seq` (a lost event). */
  dropNext(): void
  /** How many streams were opened so far (a reconnect opens a new one). */
  stats(): { subscribes: number }
  /** Back to the seed. */
  reset(): void
}
export type MockApi = VonhacApi & { demo: MockHooks }

type EventBody = LiveEvent extends infer E ? (E extends unknown ? Omit<E, 'seq'> : never) : never

interface ClassRec {
  id: string
  name: string
  grade: Grade
  joinCode: string
  pictureCodeEnabled: boolean
}
interface StudentRec {
  id: string
  classId: string
  displayName: string
  animal: AnimalId
  color: ColorId
  /** The real server stores a hash; the mock keeps the code. */
  pictureCode: AnimalId[] | null
  lastActiveAt?: string
}
interface Sub {
  kind: 'tv' | 'hs'
  key: string
  cb: (e: LiveEvent) => void
  seq: number
  started: boolean
}

/** TV code that never exists: the mock closes that stream at once, like the real 404. */
export const NO_TV_CODE = 'KHONGCO'
/** Same cap as the class list wrapper of the contract (`parseClassList`). */
const MAX_CLASSES = 100
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const TV_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const fail = (code: ApiErrorCode, message: string): never => {
  throw new ApiCallError(code, message)
}
function ok<T>(p: Parsed<T>): T {
  return p.ok ? p.value : fail('invalid-request', p.error)
}
const clone = <T>(v: T): T => structuredClone(v)
const normCode = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
const sameCode = (a: AnimalId[], b: AnimalId[] | undefined) =>
  !!b && a.length === b.length && a.every((x, i) => x === b[i])

export function createMockApi(opts: MockOptions = {}): MockApi {
  const now = opts.now ?? (() => new Date().toISOString())
  const latency = opts.latencyMs ?? 0

  let n = 0
  let rng = 0
  let classes: ClassRec[] = []
  let students: StudentRec[] = []
  let assignments: Assignment[] = []
  let submissions: Submission[] = []
  let lessons: Lesson[] = []
  let sessions: LiveSession[] = []
  let subs: Sub[] = []
  let studentId: string | null = null
  let dropNext = false
  let subscribeCount = 0
  const memory = { v: null as string | null }
  const store = opts.sessionStore ?? {
    get: () => memory.v,
    set: (v: string | null) => {
      memory.v = v
    },
  }

  const nextId = (p: string) => `${p}-${(++n).toString(36)}${(n * 7919).toString(36)}`
  const rand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return rng / 4294967296
  }
  const pick = (chars: string) => chars.charAt(Math.floor(rand() * chars.length))
  const joinCode = () => {
    for (;;) {
      const c = `${pick(LETTERS)}${pick(LETTERS)}${pick(LETTERS)}-${Math.floor(1000 + rand() * 9000)}`
      if (!classes.some((k) => k.joinCode === c)) return c
    }
  }
  const tvCodeGen = () => {
    for (;;) {
      let c = ''
      for (let i = 0; i < 6; i++) c += pick(TV_CHARS)
      if (!sessions.some((s) => s.tvCode === c)) return c
    }
  }

  function seed() {
    n = 0
    rng = 20261211
    subs = []
    sessions = []
    lessons = []
    classes = []
    students = []
    assignments = []
    submissions = []
    studentId = null
    if (opts.empty) return
    const t0 = now()
    for (const c of SEED_CLASSES) {
      classes.push({
        id: c.id,
        name: c.name,
        grade: c.grade,
        joinCode: c.joinCode,
        pictureCodeEnabled: c.pictureCodeEnabled,
      })
      for (const s of c.students)
        students.push({
          id: s.id,
          classId: c.id,
          displayName: s.displayName,
          animal: s.animal,
          color: s.color,
          pictureCode: s.pictureCode,
        })
    }
    lessons.push({
      id: 'tiet-1',
      title: 'Ba nốt đầu tiên: Đô Rê Mi',
      steps: clone(SEED_LESSON_STEPS),
      updatedAt: t0,
    })
    for (const a of SEED_ASSIGNMENTS) {
      const cls = classes.find((c) => c.id === a.classId)
      assignments.push({
        id: a.id,
        classId: a.classId,
        title: a.title,
        template: a.template,
        content: clone(a.content),
        level: defaultLevelForGrade(cls?.grade ?? 1),
        published: a.published,
        dueAt: a.dueInDays === null ? null : addDays(t0, a.dueInDays),
        createdAt: t0,
        counts: { submitted: 0, graded: 0, total: 0 },
      })
    }
    for (const s of SEED_SUBMISSIONS) {
      const a = assignments.find((x) => x.id === s.assignmentId)
      const st = students.filter((x) => x.classId === a?.classId)[s.studentIndex]
      if (!a || !st) continue
      const sub: Submission = {
        id: nextId('bai'),
        assignmentId: a.id,
        studentId: st.id,
        page: seedPage(s.studentIndex),
        submittedAt: t0,
        status: s.stars ? 'da-xem' : 'da-nop',
      }
      if (s.stars) sub.stars = s.stars
      if (s.comment) sub.comment = s.comment
      submissions.push(sub)
    }
  }
  seed()

  // ---------- helpers ----------
  const wait = async () => {
    if (latency > 0) await new Promise((r) => setTimeout(r, latency))
  }
  const cls = (id: string): ClassRec =>
    classes.find((c) => c.id === id) ?? fail('not-found', 'class not found')
  const stu = (classId: string, id: string): StudentRec =>
    students.find((s) => s.id === id && s.classId === classId) ??
    fail('not-found', 'student not found')
  const assignment = (id: string): Assignment =>
    withCounts(assignments.find((a) => a.id === id) ?? fail('not-found', 'assignment not found'))
  const classStudents = (classId: string) => students.filter((s) => s.classId === classId)
  const summary = (c: ClassRec): ClassSummary => ({
    id: c.id,
    name: c.name,
    grade: c.grade,
    joinCode: c.joinCode,
    pictureCodeEnabled: c.pictureCodeEnabled,
    studentCount: classStudents(c.id).length,
  })
  const toStudent = (s: StudentRec): Student => {
    const o: Student = {
      id: s.id,
      displayName: s.displayName,
      animal: s.animal,
      color: s.color,
      hasPictureCode: s.pictureCode !== null,
    }
    if (s.lastActiveAt) o.lastActiveAt = s.lastActiveAt
    return o
  }
  const toRef = (s: StudentRec): StudentRef => ({
    id: s.id,
    displayName: s.displayName,
    animal: s.animal,
    color: s.color,
  })
  function withCounts(a: Assignment): Assignment {
    const subs = submissions.filter((s) => s.assignmentId === a.id)
    a.counts = {
      submitted: subs.length,
      graded: subs.filter((s) => s.status === 'da-xem').length,
      total: classStudents(a.classId).length,
    }
    return a
  }
  function nameTaken(classId: string, name: string, exceptId?: string): boolean {
    const key = name.replace(/\s+/g, ' ').trim().toLowerCase()
    return classStudents(classId).some(
      (s) => s.id !== exceptId && s.displayName.replace(/\s+/g, ' ').trim().toLowerCase() === key,
    )
  }
  const me = (): StudentRec => {
    const id = studentId ?? store.get()
    const s = students.find((x) => x.id === id)
    if (!s) {
      studentId = null
      return fail('unauthenticated', 'no student session')
    }
    return s
  }
  const sessionOf = (s: StudentRec): StudentSession => {
    const c = cls(s.classId)
    return {
      studentId: s.id,
      classId: c.id,
      className: c.name,
      displayName: s.displayName,
      animal: s.animal,
      color: s.color,
    }
  }
  const cardOf = (a: Assignment, studentRec: StudentRec): StudentAssignmentCard => {
    const sub = submissions.find((x) => x.assignmentId === a.id && x.studentId === studentRec.id)
    const card: StudentAssignmentCard = {
      assignmentId: a.id,
      title: a.title,
      template: a.template,
      dueAt: a.dueAt,
      status: sub ? sub.status : 'chua-lam',
      hasComment: !!sub?.comment,
    }
    if (sub?.stars) card.stars = sub.stars
    if (sub?.sticker) card.sticker = sub.sticker
    return card
  }

  // ---------- live ----------
  function deliver(sub: Sub, e: EventBody, skip = false) {
    // `skip` simulates a lost event: the counter jumps, the client must see the gap.
    sub.seq += skip ? 2 : 1
    sub.started = true
    sub.cb({ ...e, seq: sub.seq } as LiveEvent)
  }
  const subsOf = (s: LiveSession) =>
    subs.filter((x) => (x.kind === 'tv' ? x.key === s.tvCode.toUpperCase() : x.key === s.classId))
  const liveOfClass = (classId: string) => sessions.find((s) => s.classId === classId && !s.ended)
  function broadcast(s: LiveSession, e: EventBody) {
    const skip = dropNext
    dropNext = false
    for (const sub of subsOf(s)) {
      deliver(sub, e, skip)
      // After the end, a student stream waits for the class's next lesson (starts with a snapshot).
      if (e.type === 'ended' && sub.kind === 'hs') sub.started = false
    }
  }
  function snapshotTo(sub: Sub, s: LiveSession) {
    deliver(sub, { type: 'state', session: clone(toPublicSession(s, cls(s.classId).name)) })
  }
  function matchSession(sub: Sub): LiveSession | undefined {
    return sub.kind === 'tv'
      ? sessions.find((s) => s.tvCode.toUpperCase() === sub.key)
      : liveOfClass(sub.key)
  }
  function addSub(
    kind: Sub['kind'],
    key: string,
    cb: (e: LiveEvent) => void,
    onStatus?: (s: StreamStatus) => void,
  ): Unsubscribe {
    const sub: Sub = { kind, key, cb, seq: 0, started: false }
    subscribeCount++
    subs.push(sub)
    // Like the real 404 for an unknown TV code (`NO_TV_CODE` is never a lesson).
    if (kind === 'tv' && key === NO_TV_CODE) {
      queueMicrotask(() => onStatus?.('closed'))
      return () => {}
    }
    queueMicrotask(() => onStatus?.('open'))
    // Always asynchronous, like a network stream: the first event is a state snapshot.
    queueMicrotask(() => {
      if (!subs.includes(sub) || sub.started) return
      const s = matchSession(sub)
      if (s) snapshotTo(sub, s)
    })
    return () => {
      subs = subs.filter((x) => x !== sub)
    }
  }
  function startSession(lessonId: string, classId: string, tvCode?: string): LiveSession {
    const lesson = lessons.find((l) => l.id === lessonId) ?? fail('not-found', 'lesson not found')
    cls(classId)
    if (liveOfClass(classId)) fail('conflict', 'this class already has a running lesson')
    const s: LiveSession = {
      id: nextId('live'),
      lessonId: lesson.id,
      classId,
      steps: clone(lesson.steps),
      stepIndex: 0,
      tvCode: tvCode ?? tvCodeGen(),
      locked: false,
      theme: 'light',
      teamScores: emptyScores(),
      ended: false,
    }
    sessions.push(s)
    for (const sub of subs) if (!sub.started && matchSession(sub) === s) snapshotTo(sub, s)
    return s
  }
  function spotlightOf(submissionId: string): Spotlight {
    const sub =
      submissions.find((x) => x.id === submissionId) ?? fail('not-found', 'submission not found')
    const st = students.find((x) => x.id === sub.studentId) ?? fail('not-found', 'student gone')
    const a = assignments.find((x) => x.id === sub.assignmentId)
    return {
      submissionId: sub.id,
      title: a?.title ?? '',
      page: clone(sub.page),
      author: { displayName: st.displayName, animal: st.animal, color: st.color },
    }
  }
  function runCommand(live: LiveSession, cmd: LiveCommand): LiveSession {
    if (live.ended) return live
    let next = applyCommand(live, cmd)
    const events: EventBody[] = []
    if (cmd.type === 'spotlight' && cmd.submissionId !== null) {
      const spotlight = spotlightOf(cmd.submissionId)
      next = { ...next, spotlight }
      events.push({ type: 'spotlight', spotlight })
    } else if (cmd.type === 'spotlight') events.push({ type: 'spotlight', spotlight: null })
    if (next.stepIndex !== live.stepIndex) events.push({ type: 'step', stepIndex: next.stepIndex })
    if (next.locked !== live.locked && !next.ended)
      events.push({ type: 'lock', locked: next.locked })
    if (next.theme !== live.theme) events.push({ type: 'theme', theme: next.theme })
    for (const t of Object.keys(next.teamScores) as (keyof typeof next.teamScores)[])
      if (next.teamScores[t] !== live.teamScores[t])
        events.push({ type: 'score', team: t, score: next.teamScores[t] })
    if (next.pushedAssignmentId !== live.pushedAssignmentId && next.pushedAssignmentId)
      events.push({ type: 'giao-bai', assignmentId: next.pushedAssignmentId })
    if (next.ended && !live.ended) events.push({ type: 'ended' })
    sessions = sessions.map((s) => (s.id === live.id ? next : s))
    for (const e of events) broadcast(next, e)
    return next
  }

  // ---------- the API ----------
  const api: VonhacApi = {
    async health() {
      await wait()
      return { status: 'ok', service: 'vonhac-api' }
    },

    async gvMe() {
      await wait()
      return { ...SEED_TEACHER }
    },
    async gvListClasses() {
      await wait()
      return { classes: classes.map(summary) }
    },
    async gvCreateClass(req) {
      await wait()
      const r = ok(parseCreateClassRequest(req))
      if (classes.length >= MAX_CLASSES) fail('conflict', 'too many classes')
      const c: ClassRec = {
        id: nextId('lop'),
        name: r.name,
        grade: r.grade,
        joinCode: joinCode(),
        pictureCodeEnabled: false,
      }
      classes.push(c)
      return summary(c)
    },
    async gvGetClass(classId) {
      await wait()
      const c = cls(classId)
      const detail: ClassDetail = {
        class: summary(c),
        students: classStudents(c.id).map(toStudent),
      }
      return detail
    },
    async gvUpdateClass(classId, req) {
      await wait()
      const c = cls(classId)
      const r = ok(parseUpdateClassRequest(req))
      if (r.name !== undefined) c.name = r.name
      if (r.grade !== undefined) c.grade = r.grade
      if (r.pictureCodeEnabled !== undefined) c.pictureCodeEnabled = r.pictureCodeEnabled
      if (r.regenerateJoinCode) c.joinCode = joinCode()
      return summary(c)
    },
    async gvDeleteClass(classId) {
      await wait()
      const c = cls(classId)
      const ids = new Set(assignments.filter((a) => a.classId === c.id).map((a) => a.id))
      submissions = submissions.filter((s) => !ids.has(s.assignmentId))
      assignments = assignments.filter((a) => a.classId !== c.id)
      students = students.filter((s) => s.classId !== c.id)
      classes = classes.filter((k) => k.id !== c.id)
    },
    async gvPasteRoster(classId, req) {
      await wait()
      const c = cls(classId)
      const parsed = ok(parsePasteRosterRequest(req))
      const existing = classStudents(c.id)
      const plan = planRoster(
        existing.map((s) => s.displayName),
        rosterNames(parsed),
      )
      const room = Math.max(0, MAX_CLASS_SIZE - existing.length)
      const avatars = allocateAvatars(existing, Math.min(room, plan.toCreate.length))
      const created: Student[] = []
      for (const [i, av] of avatars.entries()) {
        const rec: StudentRec = {
          id: nextId('hs'),
          classId: c.id,
          displayName: plan.toCreate[i] as string,
          animal: av.animal,
          color: av.color,
          pictureCode: null,
        }
        students.push(rec)
        created.push(toStudent(rec))
      }
      const res: PasteRosterResponse = {
        created,
        skipped: plan.skipped,
        overflow: plan.toCreate.slice(avatars.length),
      }
      return res
    },
    async gvUpdateStudent(classId, id, req) {
      await wait()
      const s = stu(classId, id)
      const r = ok(parseUpdateStudentRequest(req))
      if (nameTaken(classId, r.displayName, s.id)) fail('conflict', 'name already in the class')
      s.displayName = r.displayName
      return toStudent(s)
    },
    async gvRemoveStudent(classId, id) {
      await wait()
      const s = stu(classId, id)
      submissions = submissions.filter((x) => x.studentId !== s.id)
      students = students.filter((x) => x.id !== s.id)
    },
    async gvIssuePictureCode(classId, id) {
      await wait()
      const s = stu(classId, id)
      const code: AnimalId[] = []
      while (code.length < 4)
        code.push(ANIMAL_IDS[Math.floor(rand() * ANIMAL_IDS.length)] as AnimalId)
      s.pictureCode = code
      return { pictureCode: [...code] }
    },
    async gvClearPictureCode(classId, id) {
      await wait()
      stu(classId, id).pictureCode = null
    },

    async gvListAssignments(classId) {
      await wait()
      return {
        assignments: clone(
          assignments.filter((a) => !classId || a.classId === classId).map((a) => withCounts(a)),
        ),
      }
    },
    async gvCreateAssignment(req) {
      await wait()
      const r = ok(parseCreateAssignmentRequest(req))
      const c = cls(r.classId)
      const a: Assignment = {
        id: nextId('bt'),
        classId: c.id,
        title: r.title,
        template: r.template,
        content: clone(r.content),
        level: r.level ?? defaultLevelForGrade(c.grade),
        published: r.published,
        dueAt: r.dueAt,
        createdAt: now(),
        counts: { submitted: 0, graded: 0, total: 0 },
      }
      assignments.push(a)
      return clone(withCounts(a))
    },
    async gvGetAssignment(id) {
      await wait()
      return clone(assignment(id))
    },
    async gvUpdateAssignment(id, req) {
      await wait()
      const a = assignment(id)
      const r = ok(parseUpdateAssignmentRequest(req))
      if (r.title !== undefined) a.title = r.title
      if (r.content !== undefined) a.content = clone(r.content)
      if (r.level !== undefined) a.level = r.level
      if (r.dueAt !== undefined) a.dueAt = r.dueAt
      if (r.published !== undefined) a.published = r.published
      return clone(withCounts(a))
    },
    async gvDeleteAssignment(id) {
      await wait()
      const a = assignment(id)
      submissions = submissions.filter((s) => s.assignmentId !== a.id)
      assignments = assignments.filter((x) => x.id !== a.id)
    },
    async gvListSubmissions(id) {
      await wait()
      const a = assignment(id)
      const rows: SubmissionRow[] = classStudents(a.classId).map((s) => {
        const sub = submissions.find((x) => x.assignmentId === a.id && x.studentId === s.id)
        return sub
          ? { student: toRef(s), status: sub.status, submission: clone(sub) }
          : { student: toRef(s), status: 'chua-lam' }
      })
      return { rows }
    },
    async gvGradeSubmission(id, req) {
      await wait()
      const sub = submissions.find((s) => s.id === id) ?? fail('not-found', 'submission not found')
      const r = ok(parseGradeRequest(req))
      if (r.stars !== undefined) sub.stars = r.stars
      if (r.comment !== undefined) sub.comment = r.comment
      if (r.sticker !== undefined) sub.sticker = r.sticker
      sub.status = 'da-xem'
      return clone(sub)
    },

    async gvListLessons() {
      await wait()
      return { lessons: clone(lessons) }
    },
    async gvCreateLesson(req: LessonInput) {
      await wait()
      const r = ok(parseLessonInput(req))
      const l: Lesson = { id: nextId('tiet'), title: r.title, steps: r.steps, updatedAt: now() }
      lessons.push(l)
      return clone(l)
    },
    async gvGetLesson(id) {
      await wait()
      return clone(lessons.find((l) => l.id === id) ?? fail('not-found', 'lesson not found'))
    },
    async gvUpdateLesson(id, req) {
      await wait()
      const l = lessons.find((x) => x.id === id) ?? fail('not-found', 'lesson not found')
      const r = ok(parseLessonInput(req))
      l.title = r.title
      l.steps = r.steps
      l.updatedAt = now()
      return clone(l)
    },
    async gvDeleteLesson(id) {
      await wait()
      if (!lessons.some((l) => l.id === id)) fail('not-found', 'lesson not found')
      lessons = lessons.filter((l) => l.id !== id)
    },
    async gvStartLive(lessonId, req) {
      await wait()
      const r = ok(parseStartLiveRequest(req))
      return clone(startSession(lessonId, r.classId))
    },
    async gvGetLive(liveId) {
      await wait()
      return clone(sessions.find((s) => s.id === liveId) ?? fail('not-found', 'session not found'))
    },
    async gvLiveCommand(liveId, cmd) {
      await wait()
      const live = sessions.find((s) => s.id === liveId) ?? fail('not-found', 'session not found')
      if (live.ended) fail('session-ended', 'the lesson has ended')
      return clone(runCommand(live, cmd))
    },
    async gvListSongs() {
      await wait()
      return { songs: clone(SEED_SONGS) }
    },

    async hsJoin(req) {
      await wait()
      const r = ok(parseJoinClassRequest(req))
      const c =
        classes.find((k) => normCode(k.joinCode) === normCode(r.code)) ??
        fail('class-code-unknown', 'no class with this code')
      const res: JoinClassResponse = {
        class: { id: c.id, name: c.name, grade: c.grade },
        roster: classStudents(c.id).map(toRef),
        pictureCodeRequired: c.pictureCodeEnabled,
      }
      return res
    },
    async hsPick(req) {
      await wait()
      const r = ok(parsePickStudentRequest(req))
      const c =
        classes.find((k) => normCode(k.joinCode) === normCode(r.code)) ??
        fail('class-code-unknown', 'no class with this code')
      const s = stu(c.id, r.studentId)
      // A class with picture codes on only admits students whose code was issued and answered.
      if (c.pictureCodeEnabled && !sameCode(r.pictureCode ?? [], s.pictureCode ?? undefined))
        fail('bad-picture-code', 'wrong picture code')
      s.lastActiveAt = now()
      studentId = s.id
      store.set(s.id)
      const res: PickStudentResponse = { session: sessionOf(s) }
      return res
    },
    async hsMe() {
      await wait()
      return sessionOf(me())
    },
    async hsLogout() {
      await wait()
      studentId = null
      store.set(null)
      return { ok: true }
    },
    async hsListAssignments() {
      await wait()
      const s = me()
      const list = assignments
        .filter((a) => a.classId === s.classId && a.published)
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
        .map((a) => cardOf(a, s))
      return { assignments: list }
    },
    async hsGetAssignment(id) {
      await wait()
      const s = me()
      const a = assignments.find((x) => x.id === id && x.classId === s.classId && x.published)
      if (!a) return fail('not-found', 'assignment not found')
      const sub = submissions.find((x) => x.assignmentId === a.id && x.studentId === s.id)
      const d: StudentAssignmentDetail = {
        card: cardOf(a, s),
        content: clone(a.content),
        level: a.level,
      }
      if (sub?.comment) d.comment = sub.comment
      if (sub) {
        const { suggestedStars: _x, ...rest } = clone(sub)
        d.submission = rest
      }
      return d
    },
    async hsSubmit(id, req) {
      await wait()
      const s = me()
      const a = assignments.find((x) => x.id === id && x.classId === s.classId && x.published)
      if (!a) return fail('not-found', 'assignment not found')
      const r = ok(parseSubmitRequest(req))
      if (assignmentPhase(a, now()) === 'het-han') fail('assignment-closed', 'past the deadline')
      let sub = submissions.find((x) => x.assignmentId === a.id && x.studentId === s.id)
      if (sub && sub.status === 'da-xem') fail('conflict', 'already graded')
      if (sub) {
        sub.page = clone(r.page)
        sub.submittedAt = now()
      } else {
        sub = {
          id: nextId('bai'),
          assignmentId: a.id,
          studentId: s.id,
          page: clone(r.page),
          submittedAt: now(),
          status: 'da-nop',
        }
        submissions.push(sub)
      }
      const { suggestedStars: _x, ...out } = clone(sub)
      const res: StudentSubmission = out
      return res
    },
    async hsLive() {
      await wait()
      const s = me()
      const live = liveOfClass(s.classId)
      const res: StudentLiveResponse = {
        live: live ? { sessionId: live.id, locked: live.locked, ended: false } : null,
      }
      return res
    },

    subscribeTv(tvCode, onEvent, onStatus) {
      return addSub('tv', tvCode.trim().toUpperCase(), onEvent, onStatus)
    },
    subscribeStudentLive(onEvent, onStatus) {
      const id = studentId ?? store.get()
      const s = students.find((x) => x.id === id)
      // Not signed in: the real stream answers 401, the mock simply stays silent.
      if (!s) return () => {}
      return addSub('hs', s.classId, onEvent, onStatus)
    },
  }

  const demo: MockHooks = {
    startDemoLive(tvCode) {
      const c = classes[0] ?? fail('not-found', 'no class')
      const l = lessons[0] ?? fail('not-found', 'no lesson')
      const running = liveOfClass(c.id)
      if (running) runCommand(running, { type: 'end' })
      return clone(startSession(l.id, c.id, tvCode))
    },
    dropNext() {
      dropNext = true
    },
    stats: () => ({ subscribes: subscribeCount }),
    command(cmd) {
      const live = sessions.find((x) => !x.ended) ?? fail('not-found', 'no running lesson')
      return clone(runCommand(live, cmd))
    },
    reset() {
      store.set(null)
      seed()
    },
  }
  return Object.assign(api, { demo }) as MockApi
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}
