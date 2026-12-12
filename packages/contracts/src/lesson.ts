import { arr, at, bad, id, int, iso, oneOf, opt, type Parsed, rec, run, str } from './validate'

/** Lesson module: a lesson is a script of steps the TV shows one at a time. */

export const STEP_TYPES = [
  'chao-lop',
  'dan-lon',
  'bai-hat',
  'thu-thach',
  'bai-hay',
  'thi-dua',
  'dong-ho',
] as const
export type StepType = (typeof STEP_TYPES)[number]

export const STEP_LABELS: Record<StepType, string> = {
  'chao-lop': 'Chào lớp',
  'dan-lon': 'Đàn lớn',
  'bai-hat': 'Bài hát chơi theo',
  'thu-thach': 'Thử thách nghe đoán',
  'bai-hay': 'Chiếu bài hay của bạn',
  'thi-dua': 'Bảng thi đua đội',
  'dong-ho': 'Đồng hồ đếm ngược',
}

export const MAX_STEP_TITLE_LENGTH = 80
export const MAX_STEP_NOTE_LENGTH = 200
export const MAX_STEPS = 30
export const MIN_TIMER_SECONDS = 5
export const MAX_TIMER_SECONDS = 3600

interface StepBase {
  id: string
  title: string
  /** Teacher-only reminder, never shown on the TV. */
  note?: string
}

export type LessonStep =
  | (StepBase & { type: 'chao-lop' })
  | (StepBase & { type: 'dan-lon' })
  | (StepBase & { type: 'bai-hat'; songId?: string })
  | (StepBase & { type: 'thu-thach' })
  /** Shows a student's work; `submissionId` pre-selects it (the teacher can also spotlight live). */
  | (StepBase & { type: 'bai-hay'; submissionId?: string })
  | (StepBase & { type: 'thi-dua' })
  | (StepBase & { type: 'dong-ho'; seconds: number })

export interface Lesson {
  id: string
  title: string
  steps: LessonStep[]
  updatedAt: string
}

/** Body of both create and update (full replace). */
export interface LessonInput {
  title: string
  steps: LessonStep[]
}

export function readStep(v: unknown, path = 'step'): LessonStep {
  const o = rec(v, path)
  const type = oneOf(o.type, at(path, 'type'), STEP_TYPES)
  const base: StepBase = {
    id: id(o.id, at(path, 'id')),
    title: str(o.title, at(path, 'title'), MAX_STEP_TITLE_LENGTH),
  }
  const note = opt(o, 'note', (x, p) => str(x, p, MAX_STEP_NOTE_LENGTH, 0), `${path}.`)
  if (note !== undefined) base.note = note
  switch (type) {
    case 'dong-ho':
      return {
        ...base,
        type,
        seconds: int(o.seconds, at(path, 'seconds'), MIN_TIMER_SECONDS, MAX_TIMER_SECONDS),
      }
    case 'bai-hay': {
      const submissionId = opt(o, 'submissionId', id, `${path}.`)
      return submissionId === undefined ? { ...base, type } : { ...base, type, submissionId }
    }
    case 'bai-hat': {
      const songId = opt(o, 'songId', id, `${path}.`)
      return songId === undefined ? { ...base, type } : { ...base, type, songId }
    }
    default:
      return { ...base, type }
  }
}

export function readSteps(v: unknown, path = 'steps'): LessonStep[] {
  const steps = arr(v, path, MAX_STEPS).map((s, i) => readStep(s, `${path}[${i}]`))
  if (steps.length === 0) return bad(path, 'a lesson needs at least one step')
  if (new Set(steps.map((s) => s.id)).size !== steps.length)
    return bad(path, 'step ids must be unique')
  return steps
}

export function readLesson(v: unknown, path = 'lesson'): Lesson {
  const o = rec(v, path)
  return {
    id: id(o.id, at(path, 'id')),
    title: str(o.title, at(path, 'title'), 120),
    steps: readSteps(o.steps, at(path, 'steps')),
    updatedAt: iso(o.updatedAt, at(path, 'updatedAt')),
  }
}

export const parseLessonStep = (d: unknown): Parsed<LessonStep> => run(() => readStep(d))
export const parseLesson = (d: unknown): Parsed<Lesson> => run(() => readLesson(d))
export const parseLessonInput = (d: unknown): Parsed<LessonInput> =>
  run(() => {
    const o = rec(d, 'body')
    return { title: str(o.title, 'title', 120), steps: readSteps(o.steps) }
  })
