import { describe, expect, it } from 'vitest'
import { encodeQr, formatBits, MAX_BYTES, reedSolomon, versionBits } from './encode'

const bin = (n: number, w: number) => n.toString(2).padStart(w, '0')

describe('QR building blocks (known vectors)', () => {
  it('Reed-Solomon: "HELLO WORLD" version 1-M from the ISO example', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17]
    expect(reedSolomon(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23])
  })
  it('Reed-Solomon: 00 data gives 00 remainder and the generator has the right size', () => {
    expect(reedSolomon([0, 0, 0], 7)).toEqual([0, 0, 0, 0, 0, 0, 0])
  })
  it('format information for level M (spec table)', () => {
    expect(bin(formatBits(0), 15)).toBe('101010000010010')
    expect(bin(formatBits(1), 15)).toBe('101000100100101')
    expect(bin(formatBits(4), 15)).toBe('100010111111001')
    expect(bin(formatBits(7), 15)).toBe('100101010100000')
  })
  it('version information (spec table)', () => {
    expect(bin(versionBits(7), 18)).toBe('000111110010010100')
    expect(bin(versionBits(10), 18)).toBe('001010010011010011')
  })
})

describe('encodeQr', () => {
  const finder = (m: boolean[][], x: number, y: number) =>
    [0, 1, 2, 3, 4, 5, 6].every(
      (d) => m[y]?.[x + d] && m[y + 6]?.[x + d] && m[y + d]?.[x] && m[y + d]?.[x + 6],
    ) && m[y + 3]?.[x + 3]

  it('picks the smallest version and draws the finder patterns and timing', () => {
    const m = encodeQr('SQV-2058')
    expect(m.length).toBe(21) // version 1 holds 14 bytes at level M
    expect(m.every((r) => r.length === 21)).toBe(true)
    expect(finder(m, 0, 0)).toBe(true)
    expect(finder(m, 14, 0)).toBe(true)
    expect(finder(m, 0, 14)).toBe(true)
    for (let i = 8; i < 13; i++) expect(m[6]?.[i]).toBe(i % 2 === 0)
    expect(m[13]?.[8]).toBe(true) // the always-dark module
  })
  it('grows with the payload and fits the maximum', () => {
    expect(encodeQr('x'.repeat(15)).length).toBe(25)
    expect(encodeQr('x'.repeat(MAX_BYTES)).length).toBe(57)
    expect(() => encodeQr('x'.repeat(MAX_BYTES + 1))).toThrow(/do not fit/)
  })
  it('is deterministic and handles UTF-8', () => {
    expect(encodeQr('https://a.test/?ma=SQV-2058')).toEqual(encodeQr('https://a.test/?ma=SQV-2058'))
    expect(encodeQr('Lớp 2A3').length).toBe(21)
  })
  it('has both format-information copies equal', () => {
    const m = encodeQr('https://vonhac.hoangnh.online/?ma=SQV-2058')
    const n = m.length
    const first: boolean[] = []
    const second: boolean[] = []
    for (let i = 0; i <= 5; i++) first.push(m[i]?.[8] as boolean)
    first.push(m[7]?.[8] as boolean, m[8]?.[8] as boolean, m[8]?.[7] as boolean)
    for (let i = 9; i < 15; i++) first.push(m[8]?.[14 - i] as boolean)
    for (let i = 0; i < 8; i++) second.push(m[8]?.[n - 1 - i] as boolean)
    for (let i = 8; i < 15; i++) second.push(m[n - 15 + i]?.[8] as boolean)
    expect(first).toEqual(second)
  })
})
