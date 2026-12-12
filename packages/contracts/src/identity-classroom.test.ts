import { describe, expect, it } from 'vitest'
import {
  MAX_ROSTER_PASTE,
  parseClassDetail,
  parseClassSummary,
  parseCreateClassRequest,
  parsePasteRosterRequest,
  parsePasteRosterResponse,
  parsePictureCodeResponse,
  parseUpdateClassRequest,
  parseUpdateStudentRequest,
  rosterNames,
} from './classroom'
import {
  parseJoinClassRequest,
  parseJoinClassResponse,
  parseLogoutResponse,
  parsePickStudentRequest,
  parsePickStudentResponse,
  parseStudentSession,
  parseTeacherMe,
} from './identity'
import { JUNK } from './testing'

const cls = {
  id: 'c1',
  name: '2A3',
  grade: 2,
  joinCode: 'KD2A3',
  pictureCodeEnabled: true,
  studentCount: 3,
}
const stu = { id: 's1', displayName: 'Minh Anh', animal: 'meo', color: 'cam', hasPictureCode: true }
const session = {
  studentId: 's1',
  classId: 'c1',
  className: '2A3',
  displayName: 'Minh Anh',
  animal: 'meo',
  color: 'cam',
}

describe('identity validators', () => {
  it('accept well-formed bodies', () => {
    expect(
      parseTeacherMe({
        email: 'co.thuy@example.invalid',
        displayName: 'Cô Thúy',
        school: 'Kim Đồng',
      }).ok,
    ).toBe(true)
    expect(parseStudentSession(session).ok).toBe(true)
    expect(parseJoinClassRequest({ code: 'KD2A3' }).ok).toBe(true)
    expect(
      parseJoinClassResponse({
        class: { id: 'c1', name: '2A3', grade: 2 },
        roster: [stu],
        pictureCodeRequired: true,
      }).ok,
    ).toBe(true)
    expect(parsePickStudentRequest({ code: 'KD2A3', studentId: 's1' }).ok).toBe(true)
    expect(
      parsePickStudentRequest({
        code: 'KD2A3',
        studentId: 's1',
        pictureCode: ['meo', 'ca', 'ong', 'oc'],
      }).ok,
    ).toBe(true)
    expect(parsePickStudentResponse({ session }).ok).toBe(true)
    expect(parseLogoutResponse({ ok: true }).ok).toBe(true)
  })

  it('reject junk and malformed fields', () => {
    for (const p of [
      parseTeacherMe,
      parseStudentSession,
      parseJoinClassRequest,
      parseJoinClassResponse,
      parsePickStudentRequest,
      parsePickStudentResponse,
      parseLogoutResponse,
    ]) {
      for (const j of JUNK) expect(p(j).ok, `${p.name}(${String(j)})`).toBe(false)
    }
    expect(parseTeacherMe({ email: 'not-an-email', displayName: 'x', school: '' }).ok).toBe(false)
    expect(parseStudentSession({ ...session, animal: 'rong' }).ok).toBe(false)
    expect(parseStudentSession({ ...session, color: 'den' }).ok).toBe(false)
    expect(
      parsePickStudentRequest({ code: 'KD2A3', studentId: 's1', pictureCode: ['meo', 'ca', 'ong'] })
        .ok,
    ).toBe(false)
    expect(
      parsePickStudentRequest({
        code: 'KD2A3',
        studentId: 's1',
        pictureCode: ['meo', 'ca', 'ong', 'rong'],
      }).ok,
    ).toBe(false)
    expect(parsePickStudentRequest({ code: 'KD2A3', studentId: 'has space' }).ok).toBe(false)
    expect(parseLogoutResponse({ ok: false }).ok).toBe(false)
  })

  it('does not leak extra fields into the parsed value', () => {
    const r = parseStudentSession({ ...session, pictureCode: ['meo'] })
    expect(r.ok && 'pictureCode' in r.value).toBe(false)
  })
})

describe('classroom validators', () => {
  it('accept well-formed bodies', () => {
    expect(parseClassSummary(cls).ok).toBe(true)
    expect(
      parseClassDetail({ class: cls, students: [{ ...stu, lastActiveAt: '2026-12-11T01:00:00Z' }] })
        .ok,
    ).toBe(true)
    expect(parseCreateClassRequest({ name: '1A1', grade: 1 }).ok).toBe(true)
    expect(parseUpdateClassRequest({}).ok).toBe(true)
    expect(
      parseUpdateClassRequest({ pictureCodeEnabled: false, regenerateJoinCode: true }).ok,
    ).toBe(true)
    expect(parsePasteRosterResponse({ created: [stu], skipped: ['A'], overflow: [] }).ok).toBe(true)
  })

  it('reject malformed bodies', () => {
    for (const p of [
      parseClassSummary,
      parseClassDetail,
      parseCreateClassRequest,
      parsePasteRosterRequest,
      parsePasteRosterResponse,
    ]) {
      for (const j of JUNK) expect(p(j).ok, `${p.name}(${String(j)})`).toBe(false)
    }
    expect(parseClassSummary({ ...cls, grade: 4 }).ok).toBe(false)
    expect(parseClassSummary({ ...cls, studentCount: -1 }).ok).toBe(false)
    expect(parseCreateClassRequest({ name: '', grade: 1 }).ok).toBe(false)
    expect(parseUpdateClassRequest({ grade: 9 }).ok).toBe(false)
    expect(parseUpdateClassRequest({ pictureCodeEnabled: 'yes' }).ok).toBe(false)
    expect(
      parseClassDetail({ class: cls, students: [{ ...stu, lastActiveAt: 'yesterday' }] }).ok,
    ).toBe(false)
  })

  it('paste request takes text xor names', () => {
    const t = parsePasteRosterRequest({ text: '1. An\n2. Bình' })
    expect(t.ok && rosterNames(t.value)).toEqual(['An', 'Bình'])
    const n = parsePasteRosterRequest({ names: ['An', 'Bình'] })
    expect(n.ok && rosterNames(n.value)).toEqual(['An', 'Bình'])
    expect(parsePasteRosterRequest({ text: 'a', names: ['a'] }).ok).toBe(false)
    expect(parsePasteRosterRequest({}).ok).toBe(false)
    expect(parsePasteRosterRequest({ names: [1] }).ok).toBe(false)
    expect(parsePasteRosterRequest({ names: 'An' }).ok).toBe(false)
  })
})

describe('hardening', () => {
  it('pick request is bound to the class code', () => {
    expect(parsePickStudentRequest({ studentId: 's1' }).ok).toBe(false)
    expect(parsePickStudentRequest({ code: '', studentId: 's1' }).ok).toBe(false)
  })
  it('students expose hasPictureCode but class rosters shown to children do not', () => {
    expect(
      parseClassDetail({ class: cls, students: [{ ...stu, hasPictureCode: undefined }] }).ok,
    ).toBe(false)
    const j = parseJoinClassResponse({
      class: { id: 'c1', name: '2A3', grade: 2 },
      roster: [stu],
      pictureCodeRequired: true,
    })
    expect(JSON.stringify(j)).not.toContain('hasPictureCode')
  })
  it('picture code response is exactly 4 animals', () => {
    expect(parsePictureCodeResponse({ pictureCode: ['meo', 'ca', 'ong', 'oc'] }).ok).toBe(true)
    expect(parsePictureCodeResponse({ pictureCode: ['meo', 'ca', 'ong'] }).ok).toBe(false)
    expect(parsePictureCodeResponse({ pictureCode: ['meo', 'ca', 'ong', 'x'] }).ok).toBe(false)
  })
  it('text is trimmed and whitespace-only names are rejected', () => {
    const r = parseCreateClassRequest({ name: '  2A3  ', grade: 2 })
    expect(r.ok && r.value.name).toBe('2A3')
    expect(parseCreateClassRequest({ name: '   ', grade: 2 }).ok).toBe(false)
    expect(parsePasteRosterRequest({ names: ['An', '   '] }).ok).toBe(false)
    expect(parseUpdateStudentRequest({ displayName: ' \t ' }).ok).toBe(false)
    expect(parseStudentSession({ ...session, displayName: '  ' }).ok).toBe(false)
  })
  it('roster paste is capped at MAX_ROSTER_PASTE names', () => {
    const names = Array.from({ length: MAX_ROSTER_PASTE }, (_, i) => `Bạn ${i}`)
    expect(parsePasteRosterRequest({ names }).ok).toBe(true)
    expect(parsePasteRosterRequest({ names: [...names, 'Thừa'] }).ok).toBe(false)
    expect(parsePasteRosterRequest({ text: names.join('\n') }).ok).toBe(true)
    expect(parsePasteRosterRequest({ text: [...names, 'Thừa'].join('\n') }).ok).toBe(false)
  })
})
