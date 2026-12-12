import { readPage } from './assignment'
import { ANIMAL_IDS, type AnimalId, COLOR_IDS, type ColorId } from './catalogue'
import { MAX_CLASS_NAME_LENGTH } from './classroom'
import { type LessonStep, MAX_STEPS, readSteps } from './lesson'
import type { StoredPage } from './page'
import { MAX_NAME_LENGTH } from './roster'
import {
  at,
  bad,
  bool,
  id,
  int,
  oneOf,
  opt,
  type Parsed,
  type Rec,
  rec,
  run,
  str,
} from './validate'

/** Live module: a running lesson on the TV, the teacher's commands and the SSE event stream. */

export const TEAM_IDS = ['trong-hoi', 'mua-lan', 'thanh-am', 'sac-mau'] as const
export type TeamId = (typeof TEAM_IDS)[number]
export const TEAM_LABELS: Record<TeamId, string> = {
  'trong-hoi': 'Trống Hội',
  'mua-lan': 'Múa Lân',
  'thanh-am': 'Thanh Âm',
  'sac-mau': 'Sắc Màu',
}

export type TvTheme = 'light' | 'dark'
export const TV_THEMES: readonly TvTheme[] = ['light', 'dark']
export const MAX_TEAM_SCORE = 999

export type TeamScores = Record<TeamId, number>
export const emptyScores = (): TeamScores => ({
  'trong-hoi': 0,
  'mua-lan': 0,
  'thanh-am': 0,
  'sac-mau': 0,
})

/** A student's work shown big on the TV. Carries the page itself: the TV is public and has no other way to load it. */
export interface Spotlight {
  submissionId: string
  title: string
  page: StoredPage
  author: { displayName: string; animal: AnimalId; color: ColorId }
}

export interface LiveSession {
  id: string
  lessonId: string
  classId: string
  /** Snapshot of the lesson script taken when the session started (the TV needs it, and edits do not disturb a running lesson). */
  steps: LessonStep[]
  stepIndex: number
  /** Short public code of the TV page (`/tv/:code`). */
  tvCode: string
  /** All student devices are covered by the "look at the board" overlay. */
  locked: boolean
  theme: TvTheme
  teamScores: TeamScores
  spotlight?: Spotlight
  /** Last assignment the teacher pushed to student devices ("Cô giao bài"). */
  pushedAssignmentId?: string
  ended: boolean
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** A step as the public TV and student devices see it: no teacher-only `note`. */
export type PublicLessonStep = DistributiveOmit<LessonStep, 'note'>

/**
 * What leaves the teacher area: no lesson/class ids and no teacher notes. Every payload on the
 * public TV stream and the student stream is a `PublicLiveSession`, never a `LiveSession`.
 */
export type PublicLiveSession = Omit<LiveSession, 'lessonId' | 'classId' | 'steps'> & {
  /** Display name of the class (e.g. "2A3"), shown on the TV's "Chào lớp" step. The id stays private. */
  className: string
  steps: PublicLessonStep[]
}

export function toPublicSession(s: LiveSession, className: string): PublicLiveSession {
  const { lessonId: _l, classId: _c, steps, ...rest } = s
  return {
    ...rest,
    className,
    steps: steps.map((st) => {
      const { note: _n, ...pub } = st
      return pub
    }),
  }
}

export type LiveCommand =
  | { type: 'goto'; stepIndex: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'lock' }
  | { type: 'unlock' }
  | { type: 'theme'; theme: TvTheme }
  | { type: 'score'; team: TeamId; delta: 1 | -1 }
  | { type: 'spotlight'; submissionId: string | null }
  /** Push an assignment to student devices. */
  | { type: 'giao-bai'; assignmentId: string }
  | { type: 'end' }

export const LIVE_COMMAND_TYPES = [
  'goto',
  'next',
  'prev',
  'lock',
  'unlock',
  'theme',
  'score',
  'spotlight',
  'giao-bai',
  'end',
] as const

export interface StartLiveRequest {
  classId: string
}

/** What a student's device needs to know about a running lesson ("Cô đang gọi!" strip + lock overlay). */
export interface StudentLiveView {
  sessionId: string
  locked: boolean
  ended: boolean
}

/**
 * Pushed over SSE. `seq` is a per-session counter starting at 1 for the first event (always a
 * `state` snapshot) and +1 for every later event. A client that sees a gap must reconnect and use
 * the new snapshot.
 */
export type LiveEvent =
  | { seq: number; type: 'state'; session: PublicLiveSession }
  | { seq: number; type: 'step'; stepIndex: number }
  | { seq: number; type: 'lock'; locked: boolean }
  | { seq: number; type: 'theme'; theme: TvTheme }
  | { seq: number; type: 'score'; team: TeamId; score: number }
  | { seq: number; type: 'spotlight'; spotlight: Spotlight | null }
  | { seq: number; type: 'giao-bai'; assignmentId: string }
  | { seq: number; type: 'ended' }

export const LIVE_EVENT_TYPES = [
  'state',
  'step',
  'lock',
  'theme',
  'score',
  'spotlight',
  'giao-bai',
  'ended',
] as const

// ---------- readers ----------

function readSpotlight(v: unknown, path: string): Spotlight {
  const o = rec(v, path)
  const a = rec(o.author, at(path, 'author'))
  return {
    submissionId: id(o.submissionId, at(path, 'submissionId')),
    title: str(o.title, at(path, 'title'), 120, 0),
    page: readPage(o.page, at(path, 'page')),
    author: {
      displayName: str(a.displayName, at(path, 'author.displayName'), MAX_NAME_LENGTH),
      animal: oneOf(a.animal, at(path, 'author.animal'), ANIMAL_IDS),
      color: oneOf(a.color, at(path, 'author.color'), COLOR_IDS),
    },
  }
}

function readScores(v: unknown, path: string): TeamScores {
  const o = rec(v, path)
  const out = emptyScores()
  for (const k of Object.keys(o))
    if (!(TEAM_IDS as readonly string[]).includes(k)) bad(at(path, k), 'unknown team')
  for (const t of TEAM_IDS) out[t] = int(o[t], at(path, t), 0, MAX_TEAM_SCORE)
  return out
}

function readCommon(o: Rec, path: string, steps: readonly unknown[]) {
  const out = {
    id: id(o.id, at(path, 'id')),
    stepIndex: int(o.stepIndex, at(path, 'stepIndex'), 0, steps.length - 1),
    tvCode: str(o.tvCode, at(path, 'tvCode'), 12),
    locked: bool(o.locked, at(path, 'locked')),
    theme: oneOf(o.theme, at(path, 'theme'), TV_THEMES),
    teamScores: readScores(o.teamScores, at(path, 'teamScores')),
    ended: bool(o.ended, at(path, 'ended')),
  } as Omit<PublicLiveSession, 'steps' | 'className'>
  const sp = opt(o, 'spotlight', readSpotlight, `${path}.`)
  const pushed = opt(o, 'pushedAssignmentId', id, `${path}.`)
  if (sp !== undefined) out.spotlight = sp
  if (pushed !== undefined) out.pushedAssignmentId = pushed
  return out
}

export function readLiveSession(v: unknown, path = 'session'): LiveSession {
  const o = rec(v, path)
  const steps = readSteps(o.steps, at(path, 'steps'))
  return {
    ...readCommon(o, path, steps),
    lessonId: id(o.lessonId, at(path, 'lessonId')),
    classId: id(o.classId, at(path, 'classId')),
    steps,
  }
}

/** Reads a public session; a `note` on any step is dropped, ids of lesson/class are not accepted. */
export function readPublicSession(v: unknown, path = 'session'): PublicLiveSession {
  const o = rec(v, path)
  const steps = readSteps(o.steps, at(path, 'steps'))
  return {
    ...readCommon(o, path, steps),
    className: str(o.className, at(path, 'className'), MAX_CLASS_NAME_LENGTH),
    steps: steps.map((st) => {
      const { note: _n, ...pub } = st
      return pub
    }),
  }
}

function readCommand(o: Rec): LiveCommand {
  const type = oneOf(o.type, 'type', LIVE_COMMAND_TYPES)
  switch (type) {
    case 'goto':
      return { type, stepIndex: int(o.stepIndex, 'stepIndex', 0, MAX_STEPS - 1) }
    case 'theme':
      return { type, theme: oneOf(o.theme, 'theme', TV_THEMES) }
    case 'score':
      return {
        type,
        team: oneOf(o.team, 'team', TEAM_IDS),
        delta: oneOf(o.delta, 'delta', [1, -1] as const),
      }
    case 'spotlight':
      return {
        type,
        submissionId: o.submissionId === null ? null : id(o.submissionId, 'submissionId'),
      }
    case 'giao-bai':
      return { type, assignmentId: id(o.assignmentId, 'assignmentId') }
    default:
      return { type }
  }
}

function readEvent(o: Rec): LiveEvent {
  const type = oneOf(o.type, 'type', LIVE_EVENT_TYPES)
  const seq = int(o.seq, 'seq', 1, Number.MAX_SAFE_INTEGER)
  switch (type) {
    case 'state':
      return { seq, type, session: readPublicSession(o.session, 'session') }
    case 'step':
      return { seq, type, stepIndex: int(o.stepIndex, 'stepIndex', 0, MAX_STEPS - 1) }
    case 'lock':
      return { seq, type, locked: bool(o.locked, 'locked') }
    case 'theme':
      return { seq, type, theme: oneOf(o.theme, 'theme', TV_THEMES) }
    case 'score':
      return {
        seq,
        type,
        team: oneOf(o.team, 'team', TEAM_IDS),
        score: int(o.score, 'score', 0, MAX_TEAM_SCORE),
      }
    case 'spotlight':
      return {
        seq,
        type,
        spotlight: o.spotlight === null ? null : readSpotlight(o.spotlight, 'spotlight'),
      }
    case 'giao-bai':
      return { seq, type, assignmentId: id(o.assignmentId, 'assignmentId') }
    default:
      return { seq, type }
  }
}

export const parseLiveSession = (d: unknown): Parsed<LiveSession> => run(() => readLiveSession(d))
export const parsePublicLiveSession = (d: unknown): Parsed<PublicLiveSession> =>
  run(() => readPublicSession(d))
export const parseLiveCommand = (d: unknown): Parsed<LiveCommand> =>
  run(() => readCommand(rec(d, 'body')))
export const parseLiveEvent = (d: unknown): Parsed<LiveEvent> =>
  run(() => readEvent(rec(d, 'event')))
export const parseStartLiveRequest = (d: unknown): Parsed<StartLiveRequest> =>
  run(() => ({ classId: id(rec(d, 'body').classId, 'classId') }))
export const parseStudentLiveView = (d: unknown): Parsed<StudentLiveView> =>
  run(() => {
    const o = rec(d, 'body')
    return {
      sessionId: id(o.sessionId, 'sessionId'),
      locked: bool(o.locked, 'locked'),
      ended: bool(o.ended, 'ended'),
    }
  })

/**
 * Pure reducer both the API (to compute the next state of a command) and the web adapters (to apply
 * events) share. Out-of-range step moves are clamped; score never goes below 0.
 */
export function applyCommand(s: LiveSession, c: LiveCommand): LiveSession {
  if (s.ended) return s
  const last = s.steps.length - 1
  const clamp = (n: number) => Math.min(last, Math.max(0, n))
  switch (c.type) {
    case 'goto':
      return { ...s, stepIndex: clamp(c.stepIndex) }
    case 'next':
      return { ...s, stepIndex: clamp(s.stepIndex + 1) }
    case 'prev':
      return { ...s, stepIndex: clamp(s.stepIndex - 1) }
    case 'lock':
      return { ...s, locked: true }
    case 'unlock':
      return { ...s, locked: false }
    case 'theme':
      return { ...s, theme: c.theme }
    case 'score': {
      const next = Math.min(MAX_TEAM_SCORE, Math.max(0, s.teamScores[c.team] + c.delta))
      return { ...s, teamScores: { ...s.teamScores, [c.team]: next } }
    }
    case 'spotlight': {
      // Selecting needs the page, which only the server has; here we can only clear.
      if (c.submissionId === null) {
        const { spotlight: _drop, ...rest } = s
        return rest
      }
      return s
    }
    case 'giao-bai':
      return { ...s, pushedAssignmentId: c.assignmentId }
    case 'end':
      return { ...s, ended: true, locked: false }
  }
}

/** Apply a pushed event to a local copy. A `state` event replaces everything; gaps are the caller's concern. */
export function applyEvent(s: PublicLiveSession | null, e: LiveEvent): PublicLiveSession | null {
  if (e.type === 'state') return e.session
  if (!s) return s
  switch (e.type) {
    case 'step':
      return { ...s, stepIndex: e.stepIndex }
    case 'lock':
      return { ...s, locked: e.locked }
    case 'theme':
      return { ...s, theme: e.theme }
    case 'score':
      return { ...s, teamScores: { ...s.teamScores, [e.team]: e.score } }
    case 'spotlight': {
      const { spotlight: _drop, ...rest } = s
      return e.spotlight ? { ...rest, spotlight: e.spotlight } : rest
    }
    case 'giao-bai':
      return { ...s, pushedAssignmentId: e.assignmentId }
    case 'ended':
      return { ...s, ended: true, locked: false }
  }
}
