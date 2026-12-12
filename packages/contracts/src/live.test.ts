import { describe, expect, it } from 'vitest'
import {
  type LessonStep,
  parseLesson,
  parseLessonInput,
  parseLessonStep,
  STEP_TYPES,
} from './lesson'
import {
  applyCommand,
  applyEvent,
  emptyScores,
  LIVE_COMMAND_TYPES,
  LIVE_EVENT_TYPES,
  type LiveCommand,
  type LiveEvent,
  type LiveSession,
  parseLiveCommand,
  parseLiveEvent,
  parseLiveSession,
  parsePublicLiveSession,
  parseStartLiveRequest,
  parseStudentLiveView,
  TEAM_IDS,
  toPublicSession,
} from './live'
import { parseSongSummary } from './song'
import { JUNK, NOW, page, rng } from './testing'

const steps: LessonStep[] = [
  { id: 'st1', type: 'chao-lop', title: 'Chào lớp' },
  { id: 'st2', type: 'dan-lon', title: 'Đàn lớn', note: 'Mẫu 3 nốt' },
  { id: 'st3', type: 'bai-hay', title: 'Bài hay', submissionId: 'u1' },
  { id: 'st4', type: 'dong-ho', title: 'Đếm ngược', seconds: 120 },
]
const session: LiveSession = {
  id: 'l1',
  lessonId: 'le1',
  classId: 'c1',
  steps,
  stepIndex: 0,
  tvCode: 'TV42',
  locked: false,
  theme: 'light',
  teamScores: emptyScores(),
  ended: false,
}

describe('lesson steps (discriminated union)', () => {
  it('accepts every step type', () => {
    for (const t of STEP_TYPES) {
      const body = { id: 'x', type: t, title: 'T', ...(t === 'dong-ho' ? { seconds: 30 } : {}) }
      expect(parseLessonStep(body).ok, t).toBe(true)
    }
  })
  it('requires seconds for dong-ho within bounds', () => {
    expect(parseLessonStep({ id: 'x', type: 'dong-ho', title: 'T' }).ok).toBe(false)
    for (const s of [0, 4, 3601, 1.5, '30', -1])
      expect(
        parseLessonStep({ id: 'x', type: 'dong-ho', title: 'T', seconds: s }).ok,
        String(s),
      ).toBe(false)
  })
  it('rejects unknown types and junk; strips fields of other variants (property)', () => {
    for (const j of JUNK) expect(parseLessonStep(j).ok).toBe(false)
    expect(parseLessonStep({ id: 'x', type: 'quiz', title: 'T' }).ok).toBe(false)
    expect(parseLessonStep({ id: 'x', type: 'chao-lop' }).ok).toBe(false)
    const r = rng(11)
    for (let i = 0; i < 100; i++) {
      const type = STEP_TYPES[Math.floor(r() * STEP_TYPES.length)] as string
      const parsed = parseLessonStep({
        id: 'x',
        type,
        title: 'T',
        seconds: 60,
        submissionId: 'u',
        songId: 's',
      })
      expect(parsed.ok).toBe(true)
      if (!parsed.ok) continue
      expect('seconds' in parsed.value).toBe(type === 'dong-ho')
      expect('submissionId' in parsed.value).toBe(type === 'bai-hay')
      expect('songId' in parsed.value).toBe(type === 'bai-hat')
    }
  })
  it('lessons need >=1 step with unique ids', () => {
    expect(parseLesson({ id: 'le1', title: 'T', steps, updatedAt: NOW }).ok).toBe(true)
    expect(parseLessonInput({ title: 'T', steps: [] }).ok).toBe(false)
    expect(parseLessonInput({ title: 'T', steps: [steps[0], steps[0]] }).ok).toBe(false)
    expect(
      parseLessonInput({
        title: 'T',
        steps: Array.from({ length: 31 }, (_, i) => ({ ...steps[0], id: `s${i}` })),
      }).ok,
    ).toBe(false)
  })
})

describe('live session', () => {
  it('validates sessions', () => {
    expect(parseLiveSession(session).ok).toBe(true)
    expect(parseLiveSession({ ...session, stepIndex: 4 }).ok).toBe(false)
    expect(parseLiveSession({ ...session, theme: 'blue' }).ok).toBe(false)
    expect(
      parseLiveSession({ ...session, teamScores: { ...emptyScores(), 'sac-mau': -1 } }).ok,
    ).toBe(false)
    expect(parseLiveSession({ ...session, teamScores: { ...emptyScores(), 'team-x': 1 } }).ok).toBe(
      false,
    )
    const { 'mua-lan': _m, ...three } = emptyScores()
    expect(parseLiveSession({ ...session, teamScores: three }).ok).toBe(false)
    const spot = {
      submissionId: 'u1',
      title: 'T',
      page,
      author: { displayName: 'An', animal: 'ca', color: 'luc' },
    }
    expect(parseLiveSession({ ...session, spotlight: spot }).ok).toBe(true)
    expect(parseLiveSession({ ...session, spotlight: { ...spot, page: {} } }).ok).toBe(false)
    for (const j of JUNK) expect(parseLiveSession(j).ok).toBe(false)
  })
  it('start and student view', () => {
    expect(parseStartLiveRequest({ classId: 'c1' }).ok).toBe(true)
    expect(parseStartLiveRequest({}).ok).toBe(false)
    expect(parseStudentLiveView({ sessionId: 'l1', locked: true, ended: false }).ok).toBe(true)
    expect(parseStudentLiveView({ sessionId: 'l1', locked: 'yes', ended: false }).ok).toBe(false)
  })
})

const commandSamples: Record<(typeof LIVE_COMMAND_TYPES)[number], unknown> = {
  goto: { type: 'goto', stepIndex: 2 },
  next: { type: 'next' },
  prev: { type: 'prev' },
  lock: { type: 'lock' },
  unlock: { type: 'unlock' },
  theme: { type: 'theme', theme: 'dark' },
  score: { type: 'score', team: 'mua-lan', delta: 1 },
  spotlight: { type: 'spotlight', submissionId: null },
  'giao-bai': { type: 'giao-bai', assignmentId: 'a1' },
  end: { type: 'end' },
}

describe('live commands (discriminated union)', () => {
  it('accepts every command type and keeps its shape', () => {
    for (const t of LIVE_COMMAND_TYPES) {
      const r = parseLiveCommand(commandSamples[t])
      expect(r.ok, t).toBe(true)
      expect(r.ok && r.value).toEqual(commandSamples[t])
    }
  })
  it('rejects bad payloads', () => {
    for (const j of JUNK) expect(parseLiveCommand(j).ok).toBe(false)
    for (const c of [
      { type: 'jump' },
      { type: 'goto' },
      { type: 'goto', stepIndex: -1 },
      { type: 'goto', stepIndex: 1.5 },
      { type: 'theme', theme: 'red' },
      { type: 'score', team: 'x', delta: 1 },
      { type: 'score', team: 'sac-mau', delta: 2 },
      { type: 'score', team: 'sac-mau', delta: 0 },
      { type: 'giao-bai' },
      { type: 'giao-bai', assignmentId: 5 },
      { type: 'spotlight' },
      { type: 'spotlight', submissionId: 3 },
    ])
      expect(parseLiveCommand(c).ok, JSON.stringify(c)).toBe(false)
  })
  it('random command streams keep the session invariants (property)', () => {
    const r = rng(99)
    let s = session
    for (let i = 0; i < 500; i++) {
      const t = LIVE_COMMAND_TYPES[Math.floor(r() * LIVE_COMMAND_TYPES.length)] as string
      const cmd =
        t === 'goto'
          ? { type: t, stepIndex: Math.floor(r() * 10) - 2 }
          : (commandSamples as Record<string, unknown>)[t]
      const cmdScore =
        t === 'score'
          ? { type: t, team: TEAM_IDS[Math.floor(r() * 4)], delta: r() < 0.5 ? 1 : -1 }
          : cmd
      const parsed = parseLiveCommand(cmdScore)
      if (!parsed.ok) continue // out-of-range goto is rejected at the edge
      s = applyCommand(s, parsed.value)
      expect(s.stepIndex).toBeGreaterThanOrEqual(0)
      expect(s.stepIndex).toBeLessThan(steps.length)
      for (const team of TEAM_IDS) expect(s.teamScores[team]).toBeGreaterThanOrEqual(0)
      expect(parseLiveSession(s).ok).toBe(true)
    }
  })
  it('applies commands', () => {
    expect(applyCommand(session, { type: 'next' }).stepIndex).toBe(1)
    expect(applyCommand(session, { type: 'prev' }).stepIndex).toBe(0)
    expect(applyCommand({ ...session, stepIndex: 3 }, { type: 'next' }).stepIndex).toBe(3)
    expect(applyCommand(session, { type: 'lock' }).locked).toBe(true)
    expect(
      applyCommand(session, { type: 'score', team: 'sac-mau', delta: -1 }).teamScores['sac-mau'],
    ).toBe(0)
    const ended = applyCommand({ ...session, locked: true }, { type: 'end' })
    expect(ended.ended && !ended.locked).toBe(true)
    expect(applyCommand(ended, { type: 'next' })).toBe(ended)
  })
})

const eventSamples: Record<(typeof LIVE_EVENT_TYPES)[number], unknown> = {
  state: { seq: 1, type: 'state', session: toPublicSession(session, '2A3') },
  step: { seq: 2, type: 'step', stepIndex: 1 },
  lock: { seq: 3, type: 'lock', locked: true },
  theme: { seq: 4, type: 'theme', theme: 'dark' },
  score: { seq: 5, type: 'score', team: 'thanh-am', score: 3 },
  spotlight: { seq: 6, type: 'spotlight', spotlight: null },
  'giao-bai': { seq: 8, type: 'giao-bai', assignmentId: 'a1' },
  ended: { seq: 7, type: 'ended' },
}

describe('live events (discriminated union)', () => {
  it('accepts every event type', () => {
    for (const t of LIVE_EVENT_TYPES) expect(parseLiveEvent(eventSamples[t]).ok, t).toBe(true)
  })
  it('requires a positive integer seq and a known type', () => {
    for (const t of LIVE_EVENT_TYPES) {
      const ev = eventSamples[t] as Record<string, unknown>
      for (const seq of [0, -1, 1.5, '1', undefined])
        expect(parseLiveEvent({ ...ev, seq }).ok, `${t} seq=${String(seq)}`).toBe(false)
    }
    for (const j of JUNK) expect(parseLiveEvent(j).ok).toBe(false)
    expect(parseLiveEvent({ seq: 1, type: 'boom' }).ok).toBe(false)
    expect(parseLiveEvent({ seq: 1, type: 'score', team: 'sac-mau', score: -2 }).ok).toBe(false)
    expect(
      parseLiveEvent({
        seq: 1,
        type: 'state',
        session: { ...toPublicSession(session, '2A3'), steps: [] },
      }).ok,
    ).toBe(false)
  })
  it('replaying commands as events reproduces the state', () => {
    const cmds: LiveCommand[] = [
      { type: 'next' },
      { type: 'lock' },
      { type: 'score', team: 'trong-hoi', delta: 1 },
      { type: 'theme', theme: 'dark' },
      { type: 'giao-bai', assignmentId: 'a1' },
      { type: 'end' },
    ]
    let server = session
    let client = applyEvent(null, {
      seq: 1,
      type: 'state',
      session: toPublicSession(session, '2A3'),
    })
    let seq = 1
    for (const c of cmds) {
      server = applyCommand(server, c)
      const ev: LiveEvent =
        c.type === 'next'
          ? { seq: ++seq, type: 'step', stepIndex: server.stepIndex }
          : c.type === 'lock'
            ? { seq: ++seq, type: 'lock', locked: server.locked }
            : c.type === 'score'
              ? { seq: ++seq, type: 'score', team: c.team, score: server.teamScores[c.team] }
              : c.type === 'theme'
                ? { seq: ++seq, type: 'theme', theme: server.theme }
                : c.type === 'giao-bai'
                  ? { seq: ++seq, type: 'giao-bai', assignmentId: c.assignmentId }
                  : { seq: ++seq, type: 'ended' }
      client = applyEvent(client, ev)
    }
    expect(client).toEqual(toPublicSession(server, '2A3'))
  })
})

describe('public view (no teacher-only data)', () => {
  const noted: LessonStep[] = steps.map((st) => ({ ...st, note: 'bí mật của cô' }))
  const full: LiveSession = { ...session, steps: noted, pushedAssignmentId: 'a1' }
  it('toPublicSession drops notes, lessonId and classId', () => {
    const pub = toPublicSession(full, '2A3')
    const json = JSON.stringify(pub)
    expect(json).not.toContain('bí mật')
    expect(json).not.toContain('"note"')
    expect(pub).not.toHaveProperty('lessonId')
    expect(pub).not.toHaveProperty('classId')
    expect(pub.className).toBe('2A3')
    expect(pub.pushedAssignmentId).toBe('a1')
    expect(pub.steps.map((x) => x.type)).toEqual(noted.map((x) => x.type))
  })
  it('state events strip a leaked note when parsed', () => {
    const leaky = { seq: 1, type: 'state', session: { ...full, className: '2A3' } }
    const r = parseLiveEvent(leaky)
    expect(r.ok).toBe(true)
    const json = JSON.stringify(r.ok ? r.value : null)
    expect(json).not.toContain('"note"')
    expect(json).not.toContain('lessonId')
    expect(parsePublicLiveSession({ ...full, className: '2A3' }).ok).toBe(true)
    expect(parsePublicLiveSession(full).ok).toBe(false)
  })
  it('the teacher session keeps notes', () => {
    const r = parseLiveSession(full)
    expect(JSON.stringify(r.ok ? r.value : null)).toContain('bí mật')
  })
  it('giao-bai sets the pushed assignment', () => {
    expect(applyCommand(session, { type: 'giao-bai', assignmentId: 'a9' }).pushedAssignmentId).toBe(
      'a9',
    )
  })
})

describe('songs', () => {
  it('validate summaries', () => {
    const song = {
      id: 's1',
      title: 'Con cò bé bé',
      source: 'musicxml',
      author: 'Dân ca',
      status: 'da-duyet',
    }
    expect(parseSongSummary(song).ok).toBe(true)
    expect(parseSongSummary({ ...song, status: 'cho' }).ok).toBe(false)
    expect(parseSongSummary({ ...song, source: 'mp3' }).ok).toBe(false)
    expect(parseSongSummary({ ...song, title: '' }).ok).toBe(false)
  })
})
