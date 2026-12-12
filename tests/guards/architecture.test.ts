import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

/** Mechanical guards for architecture.yml that dependency-cruiser cannot express. */

const root = resolve(import.meta.dirname, '..', '..')
const arch = parse(readFileSync(join(root, 'architecture.yml'), 'utf8')) as {
  rings: Record<string, string[]>
  frontend: { root: string; fsd_layers: string[]; sliced_layers: string[] }
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'dist-types') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const sources = (dir: string) =>
  walk(join(root, dir)).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))

describe('workspace layout', () => {
  it('every ring path exists', () => {
    for (const p of Object.values(arch.rings).flat())
      expect(existsSync(join(root, p)), p).toBe(true)
  })
})

describe('ring 0 is pure', () => {
  const banned: [string, RegExp][] = [
    ['Date.now', /\bDate\.now\b/],
    ['new Date()', /\bnew Date\b/],
    ['Math.random', /\bMath\.random\b/],
    ['performance.now', /\bperformance\.now\b/],
    ['setTimeout/setInterval', /\bset(?:Timeout|Interval)\b/],
    ['window', /\bwindow\b/],
    ['document', /\bdocument\./],
    ['localStorage', /\blocalStorage\b/],
    ['fetch', /\bfetch\s*\(/],
    ['crypto', /\bcrypto\b/],
    ['XMLHttpRequest', /\bXMLHttpRequest\b/],
    ['console', /\bconsole\./],
    ['process', /\bprocess\./],
  ]
  for (const pkg of arch.rings.ring0 ?? []) {
    it(`${pkg} has no clock, random, DOM or I/O`, () => {
      const hits: string[] = []
      for (const file of sources(pkg)) {
        // Strip comments so prose may mention these words.
        const text = readFileSync(file, 'utf8')
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|[^:])\/\/.*$/gm, '$1')
        for (const [name, rx] of banned) if (rx.test(text)) hits.push(`${file}: ${name}`)
      }
      expect(hits).toEqual([])
    })
  }
})

describe('ring 0 compiler settings stay environment-free', () => {
  for (const pkg of arch.rings.ring0 ?? []) {
    it(`${pkg}/tsconfig.json keeps types: [] and no DOM lib`, () => {
      const cfg = JSON.parse(readFileSync(join(root, pkg, 'tsconfig.json'), 'utf8')) as {
        compilerOptions?: { types?: unknown; lib?: string[] }
      }
      expect(cfg.compilerOptions?.types).toEqual([])
      const base = JSON.parse(readFileSync(join(root, 'tsconfig.base.json'), 'utf8')) as {
        compilerOptions: { lib?: string[] }
      }
      const libs = [...(cfg.compilerOptions?.lib ?? base.compilerOptions.lib ?? [])]
      expect(libs.filter((l) => /dom|webworker|node/i.test(l))).toEqual([])
    })
  }
})

describe('frontend slices', () => {
  const src = join(root, arch.frontend.root)
  for (const layer of arch.frontend.sliced_layers) {
    it(`every slice in ${layer}/ has an index.ts public API`, () => {
      const missing = readdirSync(join(src, layer))
        .filter((n) => statSync(join(src, layer, n)).isDirectory())
        .filter((n) => !existsSync(join(src, layer, n, 'index.ts')))
      expect(missing).toEqual([])
    })
  }
  it('only the known FSD layers exist at the top of the source tree', () => {
    const dirs = readdirSync(src).filter((n) => statSync(join(src, n)).isDirectory())
    expect(dirs.sort()).toEqual([...arch.frontend.fsd_layers].sort())
  })
})
