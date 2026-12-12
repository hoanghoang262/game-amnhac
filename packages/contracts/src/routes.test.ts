import { describe, expect, it } from 'vitest'
import { parseSubmissionRowList } from './assignment'
import {
  API_ERROR_CODES,
  API_ERROR_STATUS,
  apiError,
  parseApiError,
  parseAssignmentList,
  parseClassList,
  parseLessonList,
  parseSongList,
  parseStudentAssignmentList,
  parseStudentLiveResponse,
  ROUTES,
  routePath,
} from './routes'
import { JUNK, NOW } from './testing'

const flat = (o: object): string[] =>
  Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : flat(v as object)))

describe('routes', () => {
  it('stay in their namespaces and are unique', () => {
    expect(Object.values(ROUTES.gv).every((p) => p.startsWith('/api/gv/'))).toBe(true)
    expect(Object.values(ROUTES.hs).every((p) => p.startsWith('/api/hs/'))).toBe(true)
    expect(Object.values(ROUTES.live).every((p) => p.startsWith('/api/live/'))).toBe(true)
    const all = flat(ROUTES)
    expect(new Set(all).size).toBe(all.length)
  })
  it('fills and encodes params', () => {
    expect(routePath(ROUTES.gv.student, { classId: 'c1', studentId: 'a/b' })).toBe(
      '/api/gv/classes/c1/students/a%2Fb',
    )
    expect(routePath(ROUTES.hs.join)).toBe('/api/hs/join')
    expect(routePath(ROUTES.gv.class)).toBe('/api/gv/classes/:classId')
  })
})

describe('errors', () => {
  it('every code has a 4xx/5xx status and round-trips', () => {
    for (const c of API_ERROR_CODES) {
      expect(API_ERROR_STATUS[c]).toBeGreaterThanOrEqual(400)
      const r = parseApiError(apiError(c, 'm'))
      expect(r.ok && r.value.error.code).toBe(c)
    }
  })
  it('rejects unknown codes and junk', () => {
    expect(parseApiError({ error: { code: 'oops', message: 'x' } }).ok).toBe(false)
    expect(parseApiError({ error: { code: 'internal' } }).ok).toBe(false)
    for (const j of JUNK) expect(parseApiError(j).ok).toBe(false)
  })
})

describe('list wrappers', () => {
  it('parse arrays and reject wrong shapes', () => {
    const cls = {
      id: 'c1',
      name: '2A3',
      grade: 2,
      joinCode: 'K',
      pictureCodeEnabled: false,
      studentCount: 0,
    }
    const ok = parseClassList({ classes: [cls] })
    expect(ok.ok && ok.value.classes).toEqual([cls])
    expect(parseClassList({ classes: [{ ...cls, grade: 7 }] }).ok).toBe(false)
    expect(parseClassList({ classes: {} }).ok).toBe(false)
    for (const p of [
      parseClassList,
      parseAssignmentList,
      parseLessonList,
      parseSongList,
      parseStudentAssignmentList,
    ]) {
      for (const j of JUNK) expect(p(j).ok).toBe(false)
      expect(p({}).ok).toBe(false)
    }
    expect(parseSongList({ songs: [] }).ok).toBe(true)
    expect(
      parseLessonList({ lessons: [{ id: 'x', title: 't', steps: [], updatedAt: NOW }] }).ok,
    ).toBe(false)
  })
})

describe('wrappers match the interface shapes', () => {
  it('student live response is nullable', () => {
    expect(parseStudentLiveResponse({ live: null }).ok).toBe(true)
    expect(
      parseStudentLiveResponse({ live: { sessionId: 'l1', locked: true, ended: false } }).ok,
    ).toBe(true)
    expect(parseStudentLiveResponse({ live: {} }).ok).toBe(false)
    expect(parseStudentLiveResponse({}).ok).toBe(false)
  })
  it('submission row list wraps rows', () => {
    expect(parseSubmissionRowList({ rows: [] })).toEqual({ ok: true, value: { rows: [] } })
    expect(parseSubmissionRowList({ rows: {} }).ok).toBe(false)
  })
  it('picture-code route sits under the student', () => {
    expect(ROUTES.gv.pictureCode).toBe(`${ROUTES.gv.student}/picture-code`)
  })
})
