import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '..', '..')
const doc = readFileSync(join(root, 'docs/contracts/api.md'), 'utf8')
const routesSrc = readFileSync(join(root, 'packages/contracts/src/routes.ts'), 'utf8')

/** Route patterns are read from the source text (a guard test must not import across the package root). */
function routePatterns(): string[] {
  const start = routesSrc.indexOf('export const ROUTES')
  const end = routesSrc.indexOf('} as const', start)
  return [...routesSrc.slice(start, end).matchAll(/'(\/api\/[^']+)'/g)].map((m) => m[1] as string)
}

describe('docs/contracts/api.md', () => {
  it('lists every ROUTES entry', () => {
    const patterns = routePatterns()
    expect(patterns.length).toBeGreaterThan(25)
    expect(patterns.filter((p) => !doc.includes(`\`${p}`))).toEqual([])
  })
})
