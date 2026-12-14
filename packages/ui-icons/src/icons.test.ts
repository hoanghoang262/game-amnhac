import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ART_BY_NAME } from './art'
import { ICONS, Icon, type IconName } from './index'

const names = Object.keys(ICONS) as IconName[]
const render = (props: Parameters<typeof Icon>[0]) =>
  renderToStaticMarkup(createElement(Icon, props))

describe('ui-icons contract', () => {
  it('has exactly the contracted names per group', () => {
    const count = (g: string) => names.filter((n) => ICONS[n].group === g).length
    expect([
      count('teacher'),
      count('student'),
      count('status'),
      count('tv'),
      count('instruments'),
    ]).toEqual([27, 23, 8, 8, 11])
  })

  it('uses the compact drawing at 24px and the full one at 48px', () => {
    for (const n of ['toc-do', 'lop-hoc'] as const) {
      expect(render({ name: n, size: 24 })).not.toBe(render({ name: n, size: 48 }))
    }
  })

  it('has art for every name and no orphan art', () => {
    expect(Object.keys(ART_BY_NAME).sort()).toEqual([...names].sort())
  })

  it('every icon has a label, keywords and a kebab-case name', () => {
    for (const n of names) {
      expect(n).toMatch(/^[a-z]+(-[a-z]+)*$/)
      expect(ICONS[n].label.length).toBeGreaterThan(0)
      expect(ICONS[n].keywords.length).toBeGreaterThan(0)
    }
  })

  it('names and labels are unique within the product', () => {
    expect(new Set(names).size).toBe(names.length)
    const labels = names.map((n) => ICONS[n].label)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('renders every icon on a 24 grid, decorative by default', () => {
    for (const n of names) {
      const html = render({ name: n })
      expect(html).toContain('viewBox="0 0 24 24"')
      expect(html).toContain('aria-hidden="true"')
      expect(html).not.toContain('role=')
      expect(html).toContain('<path')
      expect(html).not.toContain('<filter')
    }
  })

  it('gives an accessible name when a title is passed', () => {
    for (const n of names) {
      const html = render({ name: n, title: ICONS[n].label })
      expect(html).toContain('role="img"')
      expect(html).toContain(`aria-label="${ICONS[n].label}"`)
      expect(html).toContain(`<title>${ICONS[n].label}</title>`)
      expect(html).not.toContain('aria-hidden')
    }
  })

  it('honours size, className and tone', () => {
    const html = render({ name: 'sao', size: 48, className: 'x', tone: 'on-dark' })
    expect(html).toContain('width="48"')
    expect(html).toContain('height="48"')
    expect(html).toContain('class="x"')
    expect(html).toContain('#fff3dc')
    expect(render({ name: 'sao', tone: 'note' })).toContain('#33200f')
  })

  it('keeps every path inside the 2px safe area (loose numeric check)', () => {
    for (const art of Object.values(ART_BY_NAME)) {
      if (art.transform) continue
      const all = [
        ...(art.fills ?? []).map(([d]) => d),
        ...art.ink.map((p) => (typeof p === 'string' ? p : p.d)),
      ]
      for (const d of all) {
        // absolute-only sanity: reject accidental huge coordinates
        for (const num of d.match(/-?\d*\.?\d+/g) ?? [])
          expect(Math.abs(Number(num))).toBeLessThan(30)
      }
    }
  })
})
