import { describe, expect, it } from 'vitest'
import {
  assignmentPhase,
  defaultLevelForGrade,
  parseAssignment,
  parseAssignmentContent,
  parseCreateAssignmentRequest,
  parseGradeRequest,
  parseStudentAssignmentCard,
  parseStudentAssignmentDetail,
  parseStudentSubmission,
  parseSubmission,
  parseSubmissionRow,
  parseSubmitRequest,
  parseUpdateAssignmentRequest,
  TEMPLATE_IDS,
  TEMPLATES,
} from './assignment'
import { STICKER_IDS } from './catalogue'
import { JUNK, NOW, page } from './testing'

const asg = {
  id: 'a1',
  classId: 'c1',
  title: 'Bước chân nhỏ',
  template: 'sang-tac',
  content: { kind: 'blank' },
  level: 2,
  published: true,
  dueAt: '2026-12-12T17:00:00Z',
  createdAt: NOW,
  counts: { submitted: 3, graded: 1, total: 30 },
}
const sub = {
  id: 'u1',
  assignmentId: 'a1',
  studentId: 's1',
  page,
  submittedAt: NOW,
  status: 'da-nop',
}
const card0 = {
  assignmentId: 'a1',
  title: 'T',
  template: 'sang-tac',
  dueAt: null,
  status: 'da-nop',
  hasComment: false,
}
const student = { id: 's1', displayName: 'An', animal: 'ca', color: 'luc' }

describe('templates', () => {
  it('has the six templates of the design with labels', () => {
    expect(TEMPLATE_IDS).toHaveLength(6)
    for (const t of TEMPLATE_IDS) expect(TEMPLATES[t].label.length).toBeGreaterThan(0)
    expect(TEMPLATES['hat-mau'].grades).toEqual([1])
  })
  it('level defaults to grade', () => {
    expect(defaultLevelForGrade(3)).toBe(3)
  })
})

describe('assignment content (discriminated union)', () => {
  it('accepts each variant', () => {
    expect(parseAssignmentContent({ kind: 'blank' }).ok).toBe(true)
    expect(parseAssignmentContent({ kind: 'page', page }).ok).toBe(true)
    expect(parseAssignmentContent({ kind: 'song', songId: 's1' }).ok).toBe(true)
  })
  it('rejects unknown kinds, missing payloads and invalid pages', () => {
    for (const j of JUNK) expect(parseAssignmentContent(j).ok).toBe(false)
    expect(parseAssignmentContent({ kind: 'video' }).ok).toBe(false)
    expect(parseAssignmentContent({ kind: 'page' }).ok).toBe(false)
    expect(parseAssignmentContent({ kind: 'page', page: { ...page, kind: 'other' } }).ok).toBe(
      false,
    )
    expect(parseAssignmentContent({ kind: 'page', page: { ...page, level: 9 } }).ok).toBe(false)
    expect(parseAssignmentContent({ kind: 'song' }).ok).toBe(false)
    expect(parseAssignmentContent({ kind: 'song', songId: 5 }).ok).toBe(false)
  })
  it('drops payload fields of other variants', () => {
    const r = parseAssignmentContent({ kind: 'blank', songId: 'x', page })
    expect(r.ok && r.value).toEqual({ kind: 'blank' })
  })
})

describe('assignment validators', () => {
  it('accept well-formed', () => {
    expect(parseAssignment(asg).ok).toBe(true)
    expect(parseAssignment({ ...asg, dueAt: null }).ok).toBe(true)
    expect(
      parseCreateAssignmentRequest({
        classId: 'c1',
        title: 'T',
        template: 'xep-cau',
        content: { kind: 'song', songId: 's1' },
        dueAt: null,
        published: false,
      }).ok,
    ).toBe(true)
    expect(parseUpdateAssignmentRequest({}).ok).toBe(true)
    expect(parseUpdateAssignmentRequest({ dueAt: null, level: 3 }).ok).toBe(true)
  })
  it('reject malformed', () => {
    for (const p of [
      parseAssignment,
      parseCreateAssignmentRequest,
      parseUpdateAssignmentRequest,
      parseSubmission,
      parseGradeRequest,
      parseSubmitRequest,
      parseStudentAssignmentCard,
      parseStudentAssignmentDetail,
      parseSubmissionRow,
    ]) {
      for (const j of JUNK) expect(p(j).ok, `${p.name}(${String(j)})`).toBe(false)
    }
    expect(parseAssignment({ ...asg, template: 'quiz' }).ok).toBe(false)
    expect(parseAssignment({ ...asg, level: 4 }).ok).toBe(false)
    expect(parseAssignment({ ...asg, dueAt: '12/12/2026' }).ok).toBe(false)
    expect(parseAssignment({ ...asg, dueAt: '2026-13-01T00:00:00Z' }).ok).toBe(false)
    expect(parseAssignment({ ...asg, counts: { submitted: 5, graded: 6, total: 30 } }).ok).toBe(
      false,
    )
    expect(parseAssignment({ ...asg, counts: { submitted: 31, graded: 0, total: 30 } }).ok).toBe(
      false,
    )
    expect(
      parseCreateAssignmentRequest({
        classId: 'c1',
        title: '',
        template: 'sang-tac',
        content: { kind: 'blank' },
        dueAt: null,
        published: true,
      }).ok,
    ).toBe(false)
    expect(parseUpdateAssignmentRequest({ title: 5 }).ok).toBe(false)
  })
  it('phase is derived from published and due date', () => {
    expect(assignmentPhase({ published: false, dueAt: null }, NOW)).toBe('nhap')
    expect(assignmentPhase({ published: true, dueAt: null }, NOW)).toBe('mo')
    expect(assignmentPhase({ published: true, dueAt: '2026-12-10T00:00:00Z' }, NOW)).toBe('het-han')
    expect(assignmentPhase({ published: true, dueAt: '2026-12-12T00:00:00Z' }, NOW)).toBe('mo')
  })
})

describe('submissions and grading', () => {
  it('accepts submissions with optional grading fields', () => {
    expect(parseSubmission(sub).ok).toBe(true)
    expect(
      parseSubmission({
        ...sub,
        status: 'da-xem',
        suggestedStars: 2,
        stars: 3,
        comment: 'Hay lắm',
      }).ok,
    ).toBe(true)
  })
  it('rejects bad stars, status and pages', () => {
    for (const stars of [0, 4, 1.5, '2', null])
      expect(parseSubmission({ ...sub, stars }).ok, String(stars)).toBe(false)
    expect(parseSubmission({ ...sub, suggestedStars: 7 }).ok).toBe(false)
    expect(parseSubmission({ ...sub, status: 'chua-lam' }).ok).toBe(false)
    expect(parseSubmission({ ...sub, page: {} }).ok).toBe(false)
    expect(parseSubmission({ ...sub, submittedAt: 'now' }).ok).toBe(false)
  })
  it('grade: every field optional (empty = mark as seen); stars 1..3 when given', () => {
    expect(parseGradeRequest({ stars: 3 }).ok).toBe(true)
    expect(parseGradeRequest({ stars: 1, comment: 'Tốt', sticker: 'ngoi-sao' }).ok).toBe(true)
    expect(parseGradeRequest({}).ok).toBe(true)
    expect(parseGradeRequest({ stars: 0 }).ok).toBe(false)
    expect(parseGradeRequest({ stars: 2, comment: 5 }).ok).toBe(false)
    expect(parseGradeRequest({ stars: 2, comment: 'x'.repeat(501) }).ok).toBe(false)
    expect(parseGradeRequest({ sticker: 'con-rong' }).ok).toBe(false)
    expect(parseGradeRequest({ stars: 1, audioCommentId: 'a' })).toEqual({
      ok: true,
      value: { stars: 1 },
    })
  })
  it('every sticker id is accepted on submissions and cards', () => {
    for (const sticker of STICKER_IDS) {
      expect(parseSubmission({ ...sub, sticker }).ok, sticker).toBe(true)
      expect(parseStudentAssignmentCard({ ...card0, sticker }).ok, sticker).toBe(true)
    }
    expect(parseSubmission({ ...sub, sticker: 'x' }).ok).toBe(false)
  })
  it('students never get suggestedStars', () => {
    const withSug = { ...sub, suggestedStars: 2, stars: 3 }
    const teacher = parseSubmission(withSug)
    expect(teacher.ok && teacher.value.suggestedStars).toBe(2)
    const st = parseStudentSubmission(withSug)
    expect(st.ok && 'suggestedStars' in st.value).toBe(false)
    expect(st.ok && st.value.stars).toBe(3)
    const detail = parseStudentAssignmentDetail({
      card: card0,
      content: { kind: 'blank' },
      level: 1,
      submission: withSug,
    })
    expect(JSON.stringify(detail)).not.toContain('suggestedStars')
  })
  it('timestamps must be UTC Z', () => {
    expect(parseSubmission({ ...sub, submittedAt: '2026-12-11T08:00:00+07:00' }).ok).toBe(false)
    expect(parseSubmission({ ...sub, submittedAt: '2026-12-11T08:00:00-00:00' }).ok).toBe(false)
    expect(parseAssignment({ ...asg, dueAt: '2026-12-12T17:00:00+07:00' }).ok).toBe(false)
    expect(parseSubmission({ ...sub, submittedAt: '2026-12-11T08:00:00.5Z' }).ok).toBe(true)
  })
  it('submit takes a valid page', () => {
    expect(parseSubmitRequest({ page }).ok).toBe(true)
    expect(parseSubmitRequest({ page: { ...page, measures: 'x' } }).ok).toBe(false)
  })
  it('inbox row: submission present exactly when work was handed in', () => {
    expect(parseSubmissionRow({ student, status: 'chua-lam' }).ok).toBe(true)
    expect(parseSubmissionRow({ student, status: 'da-nop', submission: sub }).ok).toBe(true)
    expect(parseSubmissionRow({ student, status: 'da-nop' }).ok).toBe(false)
    expect(parseSubmissionRow({ student, status: 'chua-lam', submission: sub }).ok).toBe(false)
  })
})

describe('student views', () => {
  const card = {
    assignmentId: 'a1',
    title: 'T',
    template: 'sang-tac',
    dueAt: null,
    status: 'da-xem',
    stars: 2,
    hasComment: true,
  }
  it('card and detail', () => {
    expect(parseStudentAssignmentCard(card).ok).toBe(true)
    expect(parseStudentAssignmentCard({ ...card, stars: 5 }).ok).toBe(false)
    expect(parseStudentAssignmentCard({ ...card, status: 'xong' }).ok).toBe(false)
    expect(
      parseStudentAssignmentDetail({ card, content: { kind: 'blank' }, level: 1, submission: sub })
        .ok,
    ).toBe(true)
    expect(parseStudentAssignmentDetail({ card, content: { kind: 'x' }, level: 1 }).ok).toBe(false)
  })
})
