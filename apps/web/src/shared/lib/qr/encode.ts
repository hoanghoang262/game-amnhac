/**
 * Small pure QR Code encoder: byte mode, error correction level M, versions 1 to 10 (up to 213
 * bytes), best of the 8 masks by the standard penalty rules. No dependency, no DOM, no clock.
 * Written from ISO/IEC 18004; the pieces with fixed answers (Reed-Solomon, format and version
 * bits) are pinned by known vectors in `qr.test.ts`.
 */

export type QrMatrix = boolean[][]

/** Per version (index 0 = version 1): EC codewords per block, then [blockCount, dataCodewords] groups. */
const BLOCKS_M: readonly { ec: number; groups: readonly (readonly [number, number])[] }[] = [
  { ec: 10, groups: [[1, 16]] },
  { ec: 16, groups: [[1, 28]] },
  { ec: 26, groups: [[1, 44]] },
  { ec: 18, groups: [[2, 32]] },
  { ec: 24, groups: [[2, 43]] },
  { ec: 16, groups: [[4, 27]] },
  { ec: 18, groups: [[4, 31]] },
  {
    ec: 22,
    groups: [
      [2, 38],
      [2, 39],
    ],
  },
  {
    ec: 22,
    groups: [
      [3, 36],
      [2, 37],
    ],
  },
  {
    ec: 26,
    groups: [
      [4, 43],
      [1, 44],
    ],
  },
]
const ALIGN: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
]

export const MAX_VERSION = BLOCKS_M.length

const dataCodewords = (v: number): number =>
  (BLOCKS_M[v - 1]?.groups ?? []).reduce((n, [count, len]) => n + count * len, 0)

/** Largest payload (bytes) the encoder accepts. */
export const MAX_BYTES = Math.floor((dataCodewords(MAX_VERSION) * 8 - 4 - 16) / 8)

// ---------- Reed-Solomon over GF(256), polynomial 0x11D ----------
const EXP = new Uint8Array(512)
const LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    EXP[i] = x
    LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255] as number
}
const mul = (a: number, b: number): number =>
  a === 0 || b === 0 ? 0 : (EXP[(LOG[a] as number) + (LOG[b] as number)] as number)

function generator(degree: number): number[] {
  let g = [1]
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(g.length + 1).fill(0)
    for (let j = 0; j < g.length; j++) {
      next[j] = (next[j] as number) ^ (g[j] as number)
      next[j + 1] = (next[j + 1] as number) ^ mul(g[j] as number, EXP[i] as number)
    }
    g = next
  }
  return g
}

/** Error-correction codewords of `data` (remainder of data * x^degree divided by the generator). */
export function reedSolomon(data: readonly number[], degree: number): number[] {
  const g = generator(degree)
  const rem = [...data, ...new Array<number>(degree).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const f = rem[i] as number
    if (f === 0) continue
    for (let j = 0; j < g.length; j++) rem[i + j] = (rem[i + j] as number) ^ mul(g[j] as number, f)
  }
  return rem.slice(data.length)
}

/** 15 format bits for error level M and a mask (BCH(15,5), XOR 0x5412). */
export function formatBits(mask: number): number {
  const data = (0 << 3) | mask // level M = 00
  let rem = data
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
  return ((data << 10) | rem) ^ 0x5412
}

/** 18 version bits (BCH(18,6)); only used from version 7. */
export function versionBits(version: number): number {
  let rem = version
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
  return (version << 12) | rem
}

function toCodewords(bytes: Uint8Array, version: number): number[] {
  const bits: number[] = []
  const put = (value: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  put(0b0100, 4)
  put(bytes.length, version < 10 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  const capacity = dataCodewords(version) * 8
  put(0, Math.min(4, capacity - bits.length))
  while (bits.length % 8) bits.push(0)
  const out: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0
    for (let j = 0; j < 8; j++) v = (v << 1) | (bits[i + j] as number)
    out.push(v)
  }
  for (let pad = 0xec; out.length < dataCodewords(version); pad ^= 0xec ^ 0x11) out.push(pad)
  return out
}

/** Split into blocks, add EC codewords, interleave (data first, then EC). */
function interleave(data: number[], version: number): number[] {
  const spec = BLOCKS_M[version - 1]
  if (!spec) throw new Error('bad version')
  const blocks: number[][] = []
  let at = 0
  for (const [count, len] of spec.groups)
    for (let i = 0; i < count; i++) {
      blocks.push(data.slice(at, at + len))
      at += len
    }
  const ecs = blocks.map((b) => reedSolomon(b, spec.ec))
  const out: number[] = []
  const longest = Math.max(...blocks.map((b) => b.length))
  for (let i = 0; i < longest; i++)
    for (const b of blocks) if (i < b.length) out.push(b[i] as number)
  for (let i = 0; i < spec.ec; i++) for (const e of ecs) out.push(e[i] as number)
  return out
}

const MASKS: readonly ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

function penalty(m: QrMatrix): number {
  const n = m.length
  let score = 0
  const line = (get: (i: number) => boolean) => {
    let run = 1
    for (let i = 1; i < n; i++) {
      if (get(i) === get(i - 1)) run++
      else {
        if (run >= 5) score += 3 + (run - 5)
        run = 1
      }
    }
    if (run >= 5) score += 3 + (run - 5)
    // finder-like 1:1:3:1:1 with four light modules on one side
    const s = Array.from({ length: n }, (_, i) => (get(i) ? '1' : '0')).join('')
    for (const re of [/1011101(?=0000)/g, /(?<=0000)1011101/g])
      score += 40 * (s.match(re)?.length ?? 0)
  }
  for (let y = 0; y < n; y++) line((i) => (m[y] as boolean[])[i] as boolean)
  for (let x = 0; x < n; x++) line((i) => (m[i] as boolean[])[x] as boolean)
  let dark = 0
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = (m[y] as boolean[])[x]
      if (v) dark++
      if (x < n - 1 && y < n - 1) {
        const r0 = m[y] as boolean[]
        const r1 = m[y + 1] as boolean[]
        if (v === r0[x + 1] && v === r1[x] && v === r1[x + 1]) score += 3
      }
    }
  score += 10 * (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1)
  return score
}

/** Encode UTF-8 text. Throws when it does not fit version 10-M (213 bytes). */
export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text)
  let version = 1
  const fits = (v: number) => bytes.length * 8 + 4 + (v < 10 ? 8 : 16) <= dataCodewords(v) * 8
  while (version <= MAX_VERSION && !fits(version)) version++
  if (version > MAX_VERSION)
    throw new Error(`QR: ${bytes.length} bytes do not fit (max ${MAX_BYTES})`)
  const size = 17 + 4 * version
  const modules: QrMatrix = Array.from({ length: size }, () => new Array<boolean>(size).fill(false))
  const fixed: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false),
  )
  const set = (x: number, y: number, dark: boolean) => {
    ;(modules[y] as boolean[])[x] = dark
    ;(fixed[y] as boolean[])[x] = true
  }

  // function patterns
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy))
        const x = cx + dx
        const y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
      }
  }
  finder(3, 3)
  finder(size - 4, 3)
  finder(3, size - 4)
  const pos = ALIGN[version - 1] as readonly number[]
  for (const [i, cx] of pos.entries())
    for (const [j, cy] of pos.entries()) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === pos.length - 1) ||
        (i === pos.length - 1 && j === 0)
      )
        continue
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }
  /** Writes the 15 format bits (two copies) and the always-dark module into `m`; marks them fixed. */
  const drawFormat = (m: QrMatrix, mask: number) => {
    const bits = formatBits(mask)
    const bit = (i: number) => ((bits >>> i) & 1) === 1
    const at = (x: number, y: number, dark: boolean) => {
      ;(m[y] as boolean[])[x] = dark
      ;(fixed[y] as boolean[])[x] = true
    }
    for (let i = 0; i <= 5; i++) at(8, i, bit(i))
    at(8, 7, bit(6))
    at(8, 8, bit(7))
    at(7, 8, bit(8))
    for (let i = 9; i < 15; i++) at(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) at(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) at(8, size - 15 + i, bit(i))
    at(8, size - 8, true)
  }
  drawFormat(modules, 0) // reserve the area; the real bits are drawn per mask below
  if (version >= 7) {
    const bits = versionBits(version)
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      set(a, b, dark)
      set(b, a, dark)
    }
  }

  // data
  const words = interleave(toCodewords(bytes, version), version)
  let k = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j
        const y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert
        if (!(fixed[y] as boolean[])[x] && k < words.length * 8) {
          ;(modules[y] as boolean[])[x] = (((words[k >>> 3] as number) >>> (7 - (k & 7))) & 1) === 1
          k++
        }
      }
  }

  // best mask
  const withMask = (mask: number): QrMatrix => {
    const m = modules.map((r) => r.slice())
    const test = MASKS[mask] as (x: number, y: number) => boolean
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (!(fixed[y] as boolean[])[x] && test(x, y))
          (m[y] as boolean[])[x] = !(m[y] as boolean[])[x]
    drawFormat(m, mask)
    return m
  }
  let best: QrMatrix | null = null
  let bestScore = Number.POSITIVE_INFINITY
  for (let mask = 0; mask < 8; mask++) {
    const m = withMask(mask)
    const p = penalty(m)
    if (p < bestScore) {
      bestScore = p
      best = m
    }
  }
  return best as QrMatrix
}
