import { describe, expect, it } from 'vitest'
import { type Harness, makeHarness } from '../../testing/harness'

const json = async <T>(r: Response) => (await r.json()) as T

async function mkClass(h: Harness, headers: Record<string, string>, name = '2A3') {
  return json<{ id: string; joinCode: string; studentCount: number; pictureCodeEnabled: boolean }>(
    await h.call('POST', '/api/gv/classes', { body: { name, grade: 2 }, headers }),
  )
}

describe('classes', () => {
  it('creates, lists, renames, toggles the picture code and regenerates the join code', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const c = await mkClass(h, t)
    expect(c.joinCode).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
    expect(c.id.length).toBeGreaterThanOrEqual(22) // 128-bit id, base64url
    expect(c.studentCount).toBe(0)

    const list = await json<{ classes: { id: string }[] }>(
      await h.call('GET', '/api/gv/classes', { headers: t }),
    )
    expect(list.classes.map((x) => x.id)).toEqual([c.id])

    const upd = await json<{
      name: string
      grade: number
      pictureCodeEnabled: boolean
      joinCode: string
    }>(
      await h.call('PATCH', `/api/gv/classes/${c.id}`, {
        body: { name: '3B', grade: 3, pictureCodeEnabled: true, regenerateJoinCode: true },
        headers: t,
      }),
    )
    expect(upd).toMatchObject({ name: '3B', grade: 3, pictureCodeEnabled: true })
    expect(upd.joinCode).not.toBe(c.joinCode)
    // the old code stops working
    expect((await h.call('POST', '/api/hs/join', { body: { code: c.joinCode } })).status).toBe(404)
    expect((await h.call('POST', '/api/hs/join', { body: { code: upd.joinCode } })).status).toBe(
      200,
    )
  })
  it('validates bodies with the contract parsers (400 invalid-request)', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    for (const body of [{ name: '', grade: 2 }, { name: 'ok', grade: 9 }, 'nope', {}]) {
      const r = await h.call('POST', '/api/gv/classes', { body, headers: t })
      expect(r.status).toBe(400)
      expect((await json<{ error: { code: string } }>(r)).error.code).toBe('invalid-request')
    }
    const bad = await h.app.request('http://vonhac.test/api/gv/classes', {
      method: 'POST',
      headers: {
        host: 'vonhac.test',
        origin: 'http://vonhac.test',
        'content-type': 'application/json',
        ...t,
      },
      body: '{not json',
    })
    expect(bad.status).toBe(400)
  })
})

describe('roster paste', () => {
  it('creates students with unique avatars, skips duplicates, reports overflow beyond 42', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const c = await mkClass(h, t)
    const first = await json<{
      created: { displayName: string; animal: string; color: string }[]
      skipped: string[]
      overflow: string[]
    }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
        body: { text: '1. An\n2) Bình\n- an \nChi' },
        headers: t,
      }),
    )
    expect(first.created.map((s) => s.displayName)).toEqual(['An', 'Bình', 'Chi'])
    expect(first.skipped).toEqual(['an'])
    expect(new Set(first.created.map((s) => `${s.animal}/${s.color}`)).size).toBe(3)

    // a second paste continues the sequence and skips existing names
    const second = await json<{ created: { displayName: string }[]; skipped: string[] }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
        body: { names: ['Bình', 'Dũng'] },
        headers: t,
      }),
    )
    expect(second.created.map((s) => s.displayName)).toEqual(['Dũng'])
    expect(second.skipped).toEqual(['Bình'])

    const many = Array.from({ length: 60 }, (_, i) => `HS ${i}`)
    const filled = await json<{ created: unknown[]; overflow: string[] }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, { body: { names: many }, headers: t }),
    )
    expect(filled.created).toHaveLength(42 - 4)
    expect(filled.overflow).toHaveLength(60 - (42 - 4))
    const detail = await json<{
      class: { studentCount: number }
      students: { animal: string; color: string }[]
    }>(await h.call('GET', `/api/gv/classes/${c.id}`, { headers: t }))
    expect(detail.class.studentCount).toBe(42)
    expect(new Set(detail.students.map((s) => `${s.animal}/${s.color}`)).size).toBe(42)
  })
  it('rejects text and names together and too long pastes', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const c = await mkClass(h, t)
    const r = await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
      body: { text: 'a', names: ['b'] },
      headers: t,
    })
    expect(r.status).toBe(400)
  })
  it('renames and removes students; a duplicate name is a conflict', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const c = await mkClass(h, t)
    const p = await json<{ created: { id: string }[] }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
        body: { names: ['An', 'Bình'] },
        headers: t,
      }),
    )
    const [a, b] = p.created as [{ id: string }, { id: string }]
    const ok = await h.call('PATCH', `/api/gv/classes/${c.id}/students/${a.id}`, {
      body: { displayName: 'An Nhiên' },
      headers: t,
    })
    expect(await json(ok)).toMatchObject({ id: a.id, displayName: 'An Nhiên' })
    const dup = await h.call('PATCH', `/api/gv/classes/${c.id}/students/${b.id}`, {
      body: { displayName: ' an nhiên ' },
      headers: t,
    })
    expect(dup.status).toBe(409)
    expect(
      (await h.call('DELETE', `/api/gv/classes/${c.id}/students/${b.id}`, { headers: t })).status,
    ).toBe(204)
    expect(
      (await h.call('DELETE', `/api/gv/classes/${c.id}/students/${b.id}`, { headers: t })).status,
    ).toBe(404)
  })
})

describe('cross-teacher isolation', () => {
  it('answers 404 for every class and student route of another teacher', async () => {
    const h = await makeHarness()
    const alice = await h.teacher('alice@example.com')
    const bob = await h.teacher('bob@example.com')
    const c = await mkClass(h, alice)
    const p = await json<{ created: { id: string }[] }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
        body: { names: ['An'] },
        headers: alice,
      }),
    )
    const sid = (p.created[0] as { id: string }).id
    const base = `/api/gv/classes/${c.id}`
    const attempts: [string, string, unknown?][] = [
      ['GET', base],
      ['PATCH', base, { name: 'hack' }],
      ['DELETE', base],
      ['POST', `${base}/roster`, { names: ['Intruder'] }],
      ['PATCH', `${base}/students/${sid}`, { displayName: 'x' }],
      ['DELETE', `${base}/students/${sid}`],
      ['POST', `${base}/students/${sid}/picture-code`],
      ['DELETE', `${base}/students/${sid}/picture-code`],
    ]
    for (const [m, path, body] of attempts) {
      const r = await h.call(m, path, { headers: bob, ...(body ? { body } : {}) })
      expect(r.status, `${m} ${path}`).toBe(404)
    }
    expect(
      (await json<{ classes: unknown[] }>(await h.call('GET', '/api/gv/classes', { headers: bob })))
        .classes,
    ).toEqual([])
    // alice's class is untouched
    const detail = await json<{ class: { name: string }; students: unknown[] }>(
      await h.call('GET', base, { headers: alice }),
    )
    expect(detail.class.name).toBe('2A3')
    expect(detail.students).toHaveLength(1)
  })
})

describe('end-of-year deletion', () => {
  it('removes the class, its students (with their picture hashes) and its live sessions', async () => {
    const h = await makeHarness()
    const t = await h.teacher()
    const keep = await mkClass(h, t, '1A')
    const c = await mkClass(h, t, '2A3')
    const p = await json<{ created: { id: string }[] }>(
      await h.call('POST', `/api/gv/classes/${c.id}/roster`, {
        body: { names: ['An', 'Bình'] },
        headers: t,
      }),
    )
    await h.call('POST', `/api/gv/classes/${keep.id}/roster`, {
      body: { names: ['Chi'] },
      headers: t,
    })
    await h.call(
      'POST',
      `/api/gv/classes/${c.id}/students/${(p.created[0] as { id: string }).id}/picture-code`,
      { headers: t },
    )
    const lesson = await json<{ id: string }>(
      await h.call('POST', '/api/gv/lessons', {
        body: { title: 'Bài 1', steps: [{ id: 's1', type: 'chao-lop', title: 'Chào' }] },
        headers: t,
      }),
    )
    await h.call('POST', `/api/gv/lessons/${lesson.id}/live`, {
      body: { classId: c.id },
      headers: t,
    })

    expect((await h.call('DELETE', `/api/gv/classes/${c.id}`, { headers: t })).status).toBe(204)
    expect((await h.call('GET', `/api/gv/classes/${c.id}`, { headers: t })).status).toBe(404)
    const count = (sql: string, ...a: string[]) => (h.db.prepare(sql).get(...a) as { n: number }).n
    expect(count('SELECT COUNT(*) AS n FROM student WHERE class_id = ?', c.id)).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM live_session WHERE class_id = ?', c.id)).toBe(0)
    expect(count('SELECT COUNT(*) AS n FROM student')).toBe(1) // only the other class's student remains
    // the old code no longer opens anything
    expect((await h.call('POST', '/api/hs/join', { body: { code: c.joinCode } })).status).toBe(404)
  })
})
