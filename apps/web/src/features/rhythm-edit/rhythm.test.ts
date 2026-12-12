import { describe, expect, it } from 'vitest'
import { snapGrid, snapTick } from './rhythm'

describe('rhythm taps snap to the beat grid', () => {
  it('quarters and longer snap to beats, shorter values to their own size', () => {
    expect([16, 8, 4, 2, 1, 3, 6].map(snapGrid)).toEqual([4, 4, 4, 2, 1, 1, 4])
  })
  it('a tap is moved back so the value stays inside the bar', () => {
    expect(snapTick(16, 13, 4)).toBe(12)
    expect(snapTick(16, 13, 8)).toBe(8)
    expect(snapTick(8, 7, 2)).toBe(6)
    expect(snapTick(8, 7, 16)).toBe(0)
  })
})
