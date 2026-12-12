import {
  ApiCallError,
  type LiveEvent,
  parseAssignmentList,
  parseClassDetail,
  parseClassList,
  parseJoinClassResponse,
  parseLiveSession,
  parsePasteRosterResponse,
  parsePublicLiveSession,
  parseStudentAssignmentList,
  parseStudentSession,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { createMockApi, NO_TV_CODE } from './mock'
import { seedPictureCode } from './seed'

const NOW = '2026-12-11T08:00:00.000Z'
const mock = () => createMockApi({ now: () => NOW })

async function code<T>(p: Promise<T>): Promise<string> {
  try {
    await p
  } catch (e) {
    if (e instanceof ApiCallError) return e.code
    throw e
  }
  return 'no-error'
}
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('mock api: teacher classes', () => {
  it('seeds a teacher and three classes that pass the contract parsers', async () => {
    const api = mock()
    expect((await api.gvMe()).email).toContain('@')
    const list = await api.gvListClasses()
    expect(parseClassList(list).ok).toBe(true)
    expect(list.classes.map((c) => c.name)).toEqual(['2A3', '1A1', '3A2'])
    const detail = await api.gvGetClass(list.classes[0]?.id as string)
    expect(parseClassDetail(detail).ok).toBe(true)
    expect(detail.students).toHaveLength(8)
    const looks = detail.students.map((s) => `${s.animal}/${s.color}`)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('is deterministic: two instances give identical data', async () => {
    const a = await mock().gvListClasses()
    const b = await mock().gvListClasses()
    expect(a).toEqual(b)
  })

  it('creates, renames and deletes a class; rejects bad names', async () => {
    const api = mock()
    const c = await api.gvCreateClass({ name: ' 2B1 ', grade: 2 })
    expect(c.name).toBe('2B1')
    expect(c.joinCode).toMatch(/^[A-Z]{3}-\d{4}$/)
    expect(c.studentCount).toBe(0)
    // two classes may share a name (different teachers' years, or a typo fixed later)
    expect((await api.gvCreateClass({ name: '2b1', grade: 2 })).id).not.toBe(c.id)
    expect(await code(api.gvCreateClass({ name: '  ', grade: 2 }))).toBe('invalid-request')
    expect(await code(api.gvCreateClass({ name: 'X', grade: 5 as never }))).toBe('invalid-request')
    const r = await api.gvUpdateClass(c.id, { name: '2B2', pictureCodeEnabled: true })
    expect(r).toMatchObject({ name: '2B2', pictureCodeEnabled: true })
    const old = r.joinCode
    expect((await api.gvUpdateClass(c.id, { regenerateJoinCode: true })).joinCode).not.toBe(old)
    await api.gvDeleteClass(c.id)
    expect(await code(api.gvGetClass(c.id))).toBe('not-found')
  })

  it('pastes a roster: skips duplicates, assigns distinct avatars, overflows at 42', async () => {
    const api = mock()
    const c = await api.gvCreateClass({ name: '1Z', grade: 1 })
    const res = await api.gvPasteRoster(c.id, { text: '1. An\n2) Bình\nAn\n- Chi' })
    expect(parsePasteRosterResponse(res).ok).toBe(true)
    expect(res.created.map((s) => s.displayName)).toEqual(['An', 'Bình', 'Chi'])
    expect(res.skipped).toEqual(['An'])
    const again = await api.gvPasteRoster(c.id, { names: ['Bình', 'Dũng'] })
    expect(again.created.map((s) => s.displayName)).toEqual(['Dũng'])
    expect(again.skipped).toEqual(['Bình'])
    const many = Array.from({ length: 60 }, (_, i) => `Bạn ${i}`)
    const big = await api.gvPasteRoster(c.id, { names: many })
    expect(big.created.length + 4).toBe(42)
    expect(big.overflow).toHaveLength(60 - big.created.length)
    const detail = await api.gvGetClass(c.id)
    const looks = new Set(detail.students.map((s) => `${s.animal}/${s.color}`))
    expect(looks.size).toBe(42)
    expect(await code(api.gvPasteRoster(c.id, { text: 'x', names: [] } as never))).toBe(
      'invalid-request',
    )
  })

  it('renames and removes a student; picture codes are issued once and clearable', async () => {
    const api = mock()
    const [c] = (await api.gvListClasses()).classes
    const id = (c?.id ?? '') as string
    const s = (await api.gvGetClass(id)).students[3]
    const first = (await api.gvGetClass(id)).students[0]
    expect(
      await code(
        api.gvUpdateStudent(id, s?.id as string, { displayName: first?.displayName ?? '' }),
      ),
    ).toBe('conflict')
    const renamed = await api.gvUpdateStudent(id, s?.id as string, { displayName: 'Bé Na' })
    expect(renamed.displayName).toBe('Bé Na')
    const pc = await api.gvIssuePictureCode(id, s?.id as string)
    expect(pc.pictureCode).toHaveLength(4)
    await api.gvClearPictureCode(id, s?.id as string)
    expect((await api.gvGetClass(id)).students[3]?.hasPictureCode).toBe(false)
    await api.gvRemoveStudent(id, s?.id as string)
    expect((await api.gvGetClass(id)).students).toHaveLength(7)
    expect(await code(api.gvRemoveStudent(id, s?.id as string))).toBe('not-found')
  })
})

describe('mock api: student side', () => {
  it('joins by code (any case, with or without the dash) and rejects unknown codes', async () => {
    const api = mock()
    const j = await api.hsJoin({ code: 'sqv2058' })
    expect(parseJoinClassResponse(j).ok).toBe(true)
    expect(j.class.name).toBe('2A3')
    expect(j.pictureCodeRequired).toBe(true)
    expect(JSON.stringify(j)).not.toContain('pictureCode"')
    expect(await code(api.hsJoin({ code: 'ZZZ-0000' }))).toBe('class-code-unknown')
    expect(await code(api.hsJoin({ code: '' }))).toBe('invalid-request')
  })

  it('needs the right picture code, then keeps a session until logout', async () => {
    const api = mock()
    expect(await code(api.hsMe())).toBe('unauthenticated')
    const j = await api.hsJoin({ code: 'SQV-2058' })
    const who = j.roster[1]?.id as string
    expect(await code(api.hsPick({ code: 'SQV-2058', studentId: who }))).toBe('bad-picture-code')
    expect(
      await code(
        api.hsPick({ code: 'SQV-2058', studentId: who, pictureCode: ['meo', 'meo', 'meo', 'meo'] }),
      ),
    ).toBe('bad-picture-code')
    const { session } = await api.hsPick({
      code: 'SQV-2058',
      studentId: who,
      pictureCode: seedPictureCode(1),
    })
    expect(parseStudentSession(session).ok).toBe(true)
    expect((await api.hsMe()).studentId).toBe(who)
    await api.hsLogout()
    expect(await code(api.hsMe())).toBe('unauthenticated')
  })

  it('refuses a student from another class and works without picture code when it is off', async () => {
    const api = mock()
    const other = await api.hsJoin({ code: 'MNT-4827' })
    expect(other.pictureCodeRequired).toBe(false)
    const mine = await api.hsJoin({ code: 'SQV-2058' })
    expect(
      await code(api.hsPick({ code: 'MNT-4827', studentId: mine.roster[0]?.id as string })),
    ).toBe('not-found')
    const r = await api.hsPick({ code: 'MNT-4827', studentId: other.roster[0]?.id as string })
    expect(r.session.className).toBe('1A1')
  })

  it('lists only published assignments of the own class with the right status', async () => {
    const api = mock()
    const j = await api.hsJoin({ code: 'SQV-2058' })
    // student index 1 has a graded submission for bt-2 (3 stars)
    await api.hsPick({
      code: 'SQV-2058',
      studentId: j.roster[1]?.id as string,
      pictureCode: seedPictureCode(1),
    })
    const list = await api.hsListAssignments()
    expect(parseStudentAssignmentList(list).ok).toBe(true)
    expect(list.assignments.map((a) => a.title).sort()).toEqual([
      'Bước chân nhỏ',
      'Ghép đủ khuông nhạc',
    ])
    const graded = list.assignments.find((a) => a.assignmentId === 'bt-2')
    expect(graded).toMatchObject({ status: 'da-xem', stars: 3, hasComment: true })
    expect(list.assignments.find((a) => a.assignmentId === 'bt-1')?.status).toBe('chua-lam')
    expect(await code(api.hsGetAssignment('bt-3'))).toBe('not-found')
  })

  it('submits work; resubmitting is fine until it is graded; past the deadline is closed', async () => {
    const api = mock()
    const j = await api.hsJoin({ code: 'SQV-2058' })
    await api.hsPick({
      code: 'SQV-2058',
      studentId: j.roster[0]?.id as string,
      pictureCode: seedPictureCode(0),
    })
    const page = (await api.hsGetAssignment('bt-1')).content
    expect(page.kind).toBe('blank')
    const sub = (await api.gvListSubmissions('bt-2')).rows.find((r) => r.submission)?.submission
    expect(sub).toBeDefined()
    const s1 = await api.hsSubmit('bt-1', { page: sub?.page as never })
    expect(s1.status).toBe('da-nop')
    await api.hsSubmit('bt-1', { page: sub?.page as never })
    expect(
      (await api.hsListAssignments()).assignments.find((a) => a.assignmentId === 'bt-1')?.status,
    ).toBe('da-nop')
    expect(await code(api.hsSubmit('bt-2', { page: sub?.page as never }))).toBe('assignment-closed')
  })
})

describe('mock api: teacher assignments', () => {
  it('creates, grades and deletes with counts', async () => {
    const api = mock()
    const cls = (await api.gvListClasses()).classes[0]?.id as string
    const a = await api.gvCreateAssignment({
      classId: cls,
      title: 'Bài mới',
      template: 'sang-tac',
      content: { kind: 'blank' },
      dueAt: null,
      published: true,
    })
    expect(a.counts.total).toBe(8)
    expect(parseAssignmentList(await api.gvListAssignments(cls)).ok).toBe(true)
    const rows = (await api.gvListSubmissions('bt-1')).rows
    expect(rows).toHaveLength(8)
    const row = rows.find((r) => r.status === 'da-nop')
    const graded = await api.gvGradeSubmission(row?.submission?.id as string, { stars: 2 })
    expect(graded).toMatchObject({ stars: 2, status: 'da-xem' })
    await api.gvDeleteAssignment(a.id)
    expect(await code(api.gvGetAssignment(a.id))).toBe('not-found')
  })
})

describe('mock api: picture codes and class cap', () => {
  it('with picture codes on, a student who has no code cannot get in', async () => {
    const api = mock()
    const c = await api.gvCreateClass({ name: '1Q', grade: 1 })
    const r = await api.gvPasteRoster(c.id, { names: ['An', 'Bình'] })
    await api.gvUpdateClass(c.id, { pictureCodeEnabled: true })
    const [an, binh] = r.created
    const join = await api.hsJoin({ code: c.joinCode })
    expect(join.pictureCodeRequired).toBe(true)
    expect(
      await code(
        api.hsPick({
          code: c.joinCode,
          studentId: an?.id as string,
          pictureCode: ['meo', 'ca', 'ong', 'oc'],
        }),
      ),
    ).toBe('bad-picture-code')
    expect(await code(api.hsPick({ code: c.joinCode, studentId: an?.id as string }))).toBe(
      'bad-picture-code',
    )
    // once the teacher issues a code, exactly that code works; Bình (no code) still cannot
    const issued = await api.gvIssuePictureCode(c.id, an?.id as string)
    const ok = await api.hsPick({
      code: c.joinCode,
      studentId: an?.id as string,
      pictureCode: issued.pictureCode,
    })
    expect(ok.session.displayName).toBe('An')
    expect(
      await code(
        api.hsPick({
          code: c.joinCode,
          studentId: binh?.id as string,
          pictureCode: issued.pictureCode,
        }),
      ),
    ).toBe('bad-picture-code')
    // switching the codes off lets a student without one in again
    await api.gvUpdateClass(c.id, { pictureCodeEnabled: false })
    expect(
      (await api.hsPick({ code: c.joinCode, studentId: binh?.id as string })).session.displayName,
    ).toBe('Bình')
  })

  it('refuses a 101st class with a conflict', async () => {
    const api = mock()
    for (let i = 0; i < 97; i++) await api.gvCreateClass({ name: `L${i}`, grade: 1 })
    expect(await code(api.gvCreateClass({ name: 'quá nhiều', grade: 1 }))).toBe('conflict')
  })
})

describe('mock api: live', () => {
  it('starts a lesson, streams state first and then events, with no teacher fields', async () => {
    const api = mock()
    const classId = (await api.gvListClasses()).classes[0]?.id as string
    const events: LiveEvent[] = []
    const off = api.subscribeTv('abc123', (e) => events.push(e))
    await tick()
    expect(events).toEqual([])
    const live = await api.gvStartLive('tiet-1', { classId })
    expect(parseLiveSession(live).ok).toBe(true)
    // the TV code is matched case-insensitively
    const demo = api.demo.startDemoLive('ABC123')
    expect(demo.tvCode).toBe('ABC123')
    await tick()
    expect(events[0]?.type).toBe('state')
    expect(events[0]?.seq).toBe(1)
    const snap = events[0]
    if (snap?.type === 'state') {
      expect(parsePublicLiveSession(snap.session).ok).toBe(true)
      expect(JSON.stringify(snap)).not.toContain('Hát chào')
      expect(JSON.stringify(snap)).not.toContain('classId')
    }
    await api.gvLiveCommand(demo.id, { type: 'next' })
    await api.gvLiveCommand(demo.id, { type: 'score', team: 'mua-lan', delta: 1 })
    await api.gvLiveCommand(demo.id, { type: 'lock' })
    expect(events.map((e) => e.type)).toEqual(['state', 'step', 'score', 'lock'])
    expect(events.map((e) => e.seq)).toEqual([1, 2, 3, 4])
    if (snap?.type === 'state') expect(snap.session.className).toBe('2A3')
    await api.gvLiveCommand(demo.id, { type: 'end' })
    expect(events.at(-1)?.type).toBe('ended')
    expect(await code(api.gvLiveCommand(demo.id, { type: 'next' }))).toBe('session-ended')
    off()
  })

  it('shows "Cô đang gọi" to the students of that class only', async () => {
    const api = mock()
    const j = await api.hsJoin({ code: 'MNT-4827' })
    await api.hsPick({ code: 'MNT-4827', studentId: j.roster[0]?.id as string })
    expect((await api.hsLive()).live).toBeNull()
    const events: LiveEvent[] = []
    api.subscribeStudentLive((e) => events.push(e))
    const classId = (await api.gvListClasses()).classes.find((c) => c.name === '1A1')?.id as string
    const s = await api.gvStartLive('tiet-1', { classId })
    await tick()
    expect((await api.hsLive()).live).toEqual({ sessionId: s.id, locked: false, ended: false })
    expect(events[0]?.type).toBe('state')
    await api.gvLiveCommand(s.id, { type: 'lock' })
    expect((await api.hsLive()).live?.locked).toBe(true)
    expect(await code(api.gvStartLive('tiet-1', { classId }))).toBe('conflict')
  })
})

describe('mock api: stream status and lost events', () => {
  it('reports open, and closes at once for a TV code that never exists', async () => {
    const api = mock()
    const status: string[] = []
    api.subscribeTv(
      'abc',
      () => {},
      (s) => status.push(s),
    )
    api.subscribeTv(
      NO_TV_CODE,
      () => {},
      (s) => status.push(`${NO_TV_CODE}:${s}`),
    )
    await tick()
    expect(status.sort()).toEqual([`${NO_TV_CODE}:closed`, 'open'])
  })

  it('dropNext makes the next event arrive with a gap in seq', async () => {
    const api = mock()
    const events: LiveEvent[] = []
    api.subscribeTv('GAP001', (e) => events.push(e))
    const live = api.demo.startDemoLive('GAP001')
    await tick()
    api.demo.dropNext()
    await api.gvLiveCommand(live.id, { type: 'next' })
    await api.gvLiveCommand(live.id, { type: 'next' })
    expect(events.map((e) => e.seq)).toEqual([1, 3, 4])
    expect(api.demo.stats().subscribes).toBe(1)
  })
})
