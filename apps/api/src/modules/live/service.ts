import {
  applyCommand,
  emptyScores,
  type Lesson,
  type LessonInput,
  type LiveCommand,
  type LiveSession,
  type PublicLiveSession,
  type StartLiveRequest,
  type StudentLiveView,
  toPublicSession,
} from '@vonhac/contracts'
import { HttpError, notFound } from '../../http/errors'
import { normalizeCode, randomCode, randomId } from '../../lib/ids'
import type { ClassroomRepository } from '../classroom/repository'
import { diffEvents } from './events'
import type { Listener, LiveHub } from './hub'
import type { LiveRepository } from './repository'

const MAX_LESSONS_PER_TEACHER = 500
/** A finished lesson's TV link keeps answering this long, then 404s. */
const ENDED_GRACE_MS = 2 * 3600 * 1000

export class LiveService {
  constructor(
    private readonly repo: LiveRepository,
    private readonly classes: ClassroomRepository,
    readonly hub: LiveHub,
    private readonly now: () => number,
  ) {}

  // ----- lessons (minimal CRUD; P4 builds on it) -----
  listLessons(teacherId: string): Lesson[] {
    return this.repo.listLessons(teacherId)
  }

  getLesson(teacherId: string, lessonId: string): Lesson {
    const l = this.repo.getLesson(teacherId, lessonId)
    if (!l) throw notFound('lesson')
    return l
  }

  createLesson(teacherId: string, input: LessonInput): Lesson {
    if (this.repo.countLessons(teacherId) >= MAX_LESSONS_PER_TEACHER) {
      throw new HttpError('conflict', 'too many lessons')
    }
    const id = randomId()
    this.repo.insertLesson(id, teacherId, input, this.now())
    return this.getLesson(teacherId, id)
  }

  updateLesson(teacherId: string, lessonId: string, input: LessonInput): Lesson {
    this.getLesson(teacherId, lessonId)
    this.repo.updateLesson(lessonId, input, this.now())
    return this.getLesson(teacherId, lessonId)
  }

  deleteLesson(teacherId: string, lessonId: string): void {
    this.getLesson(teacherId, lessonId)
    this.repo.deleteLesson(lessonId)
  }

  // ----- sessions -----
  /** Starts a lesson for one of the teacher's classes; a class has at most one running session. */
  start(teacherId: string, lessonId: string, req: StartLiveRequest): LiveSession {
    const lesson = this.getLesson(teacherId, lessonId)
    if (!this.classes.getClass(teacherId, req.classId)) throw notFound('class')
    for (const old of this.repo.activeForClass(req.classId)) this.finish(old)

    let tvCode = randomCode(6)
    while (this.repo.tvCodeTaken(tvCode)) tvCode = randomCode(6)
    const session: LiveSession = {
      id: randomId(),
      lessonId,
      classId: req.classId,
      steps: lesson.steps,
      stepIndex: 0,
      tvCode,
      locked: false,
      theme: 'light',
      teamScores: emptyScores(),
      ended: false,
    }
    this.repo.insertSession(teacherId, session, this.now())
    return session
  }

  get(teacherId: string, liveId: string): LiveSession {
    const s = this.repo.getOwnedSession(teacherId, liveId)
    if (!s) throw notFound('live session')
    return s
  }

  command(teacherId: string, liveId: string, cmd: LiveCommand): LiveSession {
    const prev = this.get(teacherId, liveId)
    if (prev.ended) throw new HttpError('session-ended', 'the lesson has ended')
    // Spotlighting a submission needs the submissions module (P3).
    if (cmd.type === 'spotlight' && cmd.submissionId !== null) throw notFound('submission')
    const next = applyCommand(prev, cmd)
    this.repo.saveSession(next, this.now())
    for (const e of diffEvents(prev, next)) this.hub.publish(liveId, e)
    if (next.ended) this.hub.closeSession(liveId)
    return next
  }

  private finish(s: LiveSession): void {
    const next = applyCommand(s, { type: 'end' })
    this.repo.saveSession(next, this.now())
    for (const e of diffEvents(s, next)) this.hub.publish(s.id, e)
    this.hub.closeSession(s.id)
  }

  /** The class is about to be deleted (rows cascade): end its running streams first. */
  classDeleting(classId: string): void {
    for (const s of this.repo.activeForClass(classId)) {
      this.hub.publish(s.id, { type: 'ended' })
      this.hub.closeSession(s.id)
    }
  }

  private className(classId: string): string {
    return this.classes.getClassById(classId)?.name ?? ''
  }

  // ----- public views -----
  tvSnapshot(tvCode: string): { id: string; view: PublicLiveSession } | undefined {
    const s = this.repo.getByTvCode(normalizeCode(tvCode), this.now() - ENDED_GRACE_MS)
    return s && { id: s.id, view: toPublicSession(s, this.className(s.classId)) }
  }

  studentSnapshot(classId: string): { id: string; view: PublicLiveSession } | undefined {
    const s = this.repo.activeForClass(classId)[0]
    return s && { id: s.id, view: toPublicSession(s, this.className(s.classId)) }
  }

  studentView(classId: string): StudentLiveView | null {
    const s = this.repo.activeForClass(classId)[0]
    return s ? { sessionId: s.id, locked: s.locked, ended: s.ended } : null
  }

  subscribe(sessionId: string, l: Listener): () => void {
    return this.hub.subscribe(sessionId, l)
  }
}
