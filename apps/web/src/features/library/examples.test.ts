import { parseStoredScore, scoreBarCapacity, toStoredScore } from '@vonhac/contracts'
import { isLyricSlot, PRESETS, ticksUsed } from '@vonhac/core'
import { describe, expect, it } from 'vitest'
import { copyOfExample, EXAMPLES, SOLFEGE } from './examples'

describe('Bài mẫu', () => {
  it('has 10 pieces with unique ids, titles and credits', () => {
    expect(EXAMPLES).toHaveLength(10)
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(10)
    expect(new Set(EXAMPLES.map((e) => e.title)).size).toBe(10)
    for (const e of EXAMPLES) expect(e.credit.length, e.id).toBeGreaterThan(3)
  })

  for (const e of EXAMPLES) {
    describe(e.title, () => {
      const s = e.score
      const cfg = PRESETS[s.preset]

      it('parses as a stored score and round-trips unchanged', () => {
        const r = parseStoredScore(JSON.parse(JSON.stringify(toStoredScore(s))))
        expect(r.ok).toBe(true)
        if (r.ok) expect(r.score).toEqual(s)
      })

      it('stays within its preset', () => {
        expect(cfg.timeSigs).toContain(s.timeSig)
        for (const n of s.melody.bars.flat()) {
          expect(cfg.noteValues.concat(cfg.restValues)).toContain(n.d)
          expect(n.tie === true && !cfg.ties).toBe(false)
        }
        for (const em of s.extraMelodies) {
          for (const n of em.bars.flat()) {
            expect(cfg.noteValues.concat(cfg.restValues)).toContain(n.d)
            expect(n.tie === true && !cfg.ties).toBe(false)
          }
        }
        for (const row of s.rhythm) {
          for (const h of row.bars.flat()) {
            expect(h.rest ? cfg.restValues : cfg.noteValues).toContain(h.d)
          }
        }
      })

      it('fills every bar exactly (a finished piece)', () => {
        const cap = scoreBarCapacity(s, 1)
        const hasMelody = s.melody.bars.some((b) => b.length > 0)
        s.melody.bars.forEach((bar, i) => {
          if (hasMelody) expect(ticksUsed(bar), `melody bar ${i + 1}`).toBe(cap)
          else expect(bar).toEqual([])
        })
        for (const em of s.extraMelodies) {
          expect(em.bars).toHaveLength(s.melody.bars.length)
          em.bars.forEach((bar, i) => {
            expect(ticksUsed(bar), `${em.id} bar ${i + 1}`).toBe(cap)
          })
        }
        for (const row of s.rhythm) {
          expect(row.bars).toHaveLength(s.melody.bars.length)
          row.bars.forEach((bar, i) => {
            expect(ticksUsed(bar), `${row.id} bar ${i + 1}`).toBe(cap)
          })
        }
        expect(s.melody.bars.length).toBeGreaterThanOrEqual(8)
        expect(s.melody.bars.length).toBeLessThanOrEqual(16)
      })

      it('has consistent ties and lyrics', () => {
        // no ties in the examples; lyrics only on pitched notes, one verse, none missing when used
        const slots = s.melody.bars.flatMap((bar, b) =>
          bar.map((n, i) => ({ n, ok: isLyricSlot(s, b, i) })),
        )
        for (const { n, ok } of slots) {
          expect(n.tie).toBeUndefined()
          if (!ok) expect(n.lyric).toBeUndefined()
        }
        const sung = slots.filter((x) => x.ok)
        const withText = sung.filter((x) => x.n.lyric?.[0])
        expect(withText.length === 0 || withText.length === sung.length).toBe(true)
        // the lyric is the solfège of the written pitch
        for (const { n } of withText) {
          expect(n.lyric?.[0]).toBe(SOLFEGE[(n.p as number) % 12])
        }
        expect(s.verses).toBe(1)
        if (s.melody.bars.some((b) => b.length > 0)) {
          expect(sung.length).toBeGreaterThan(0)
          expect(withText.length).toBe(sung.length)
        }
      })
    })
  }

  it('a copy is a separate object; the example never changes', () => {
    const first = EXAMPLES[0]
    expect(first).toBeDefined()
    if (!first) return
    const c = copyOfExample(first.id)
    expect(c).toEqual(first.score)
    expect(c).not.toBe(first.score)
    expect(Object.isFrozen(first.score)).toBe(true)
    expect(copyOfExample('nope')).toBeNull()
  })
})
