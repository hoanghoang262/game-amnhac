import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { test as base, expect, type Page } from '@playwright/test'

/**
 * Tests run against the built single file served over http (`vite preview`, see playwright.config).
 * A file:// origin loses localStorage writes when a page is reloaded right after them under CPU load
 * (Chromium), which made every "save, reload, expect it back" test flaky. The file:// case is
 * covered once, on purpose, by offline.spec.ts.
 */
export const APP_URL = process.env.E2E_URL ?? 'http://127.0.0.1:4173/'
export const FILE_URL = `file://${resolve(process.cwd(), 'dist/index.html')}`
export const LIB_KEY = 'vonhac:thu-vien:v1'
export const SCORE_PREFIX = 'vonhac:bai:'
export const OLD_LIB_KEY = 'vo-nhac-sang-tao:v1'
export const PREFS_KEY = 'vo-nhac-sang-tao:prefs:v1'

/** A 16-bar 2/4 song (Lớp 2) with 2 verses and 2 rhythm rows (drum with "ta", clappers). */
export const DEMO_SONG = readFileSync(
  resolve(process.cwd(), 'tests/e2e/fixtures/demo-song.json'),
  'utf8',
)

interface Fixtures {
  /** The app, opened (fresh storage unless `seed` is set). */
  app: Page
  /** localStorage content to start with (key -> value), written before the first load only. */
  seed: Record<string, string> | null
  /** Initial studio tab to open in the fixture ('compose' by default for editor tests; 'home' for HomeHub). */
  initialMode: 'home' | 'compose'
  /** Whether to auto-assemble a blank sheet when entering compose mode with no seed (default true). */
  autoAssemble: boolean
}

/** Enter Sáng tác mode from Trang chủ (and optionally assemble a fresh blank sheet). */
export async function openCompose(p: Page, opts: { assemble?: boolean } = {}) {
  const { assemble = true } = opts
  const composeTab = p.locator('[data-mode-tab="compose"]')
  if ((await composeTab.getAttribute('aria-selected')) !== 'true') {
    await composeTab.click()
  }
  await p.locator('.notebook-sheet').waitFor({ state: 'visible' })
  if (assemble && (await p.locator('.sv-blank-drop').count()) > 0) {
    const assembleBtn = p.locator('.jigsaw-assemble-btn')
    if (await assembleBtn.isVisible()) {
      await assembleBtn.click()
    } else {
      const mobileOpen = p.getByRole('button', { name: 'Mở hộp công cụ' })
      if (await mobileOpen.isVisible()) {
        await mobileOpen.click()
        await p.locator('.jigsaw-assemble-btn').click()
        await p.locator('.tbx-collapse-btn').click()
      } else {
        await p.locator('.sv-blank-drop').click()
      }
    }
    await p.waitForSelector('.score-svg')
  } else if (assemble) {
    await p.waitForSelector('.score-svg')
  }
}

/** Open the V8 PaperHeader "Tốc độ ▾" popover if not already open. */
export async function openTunePopover(p: Page) {
  const pop = p.locator('.sv-tune-pop')
  if ((await pop.count()) === 0) {
    await p.locator('.sv-tune-btn').click()
    await pop.waitFor({ state: 'visible' })
  }
  return pop
}

/** Set BPM via the V8 PaperHeader "Tốc độ ▾" popover and close it cleanly. */
export async function setTempo(p: Page, bpm: number) {
  await openTunePopover(p)
  await p.locator('.tempo-slider').fill(String(bpm))
  await p.locator('.tempo-slider').blur()
  await p.keyboard.press('Escape')
  await expect(p.locator('.sv-tune-pop')).toHaveCount(0)
}

/** Open a specific V8 Option A Toolbox drawer ('build' | 'notes' | 'instruments' | 'decor'). */
export async function openToolboxTab(p: Page, tab: 'build' | 'notes' | 'instruments' | 'decor') {
  const flyout = p.locator(`.tbx-flyout[data-flyout="${tab}"]`)
  if ((await flyout.count()) > 0 && (await flyout.isVisible())) return flyout
  await p.locator(`.tbx-rail-btn[data-tbx-tab="${tab}"]`).click()
  await flyout.waitFor({ state: 'visible' })
  return flyout
}

/** Every test also asserts: no console errors, no page errors, no external requests. */
export const test = base.extend<Fixtures>({
  seed: [null, { option: true }],
  initialMode: ['compose', { option: true }],
  autoAssemble: [true, { option: true }],
  app: async ({ page, seed, initialMode, autoAssemble }, use) => {
    const problems: string[] = []
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`console: ${m.text()}`)
    })
    page.on('request', (r) => {
      const u = r.url()
      const local = u.startsWith('file:') || u.startsWith(new URL(APP_URL).origin)
      if (!local && !u.startsWith('data:') && !u.startsWith('blob:')) {
        problems.push(`external request: ${u}`)
      }
    })
    await page.addInitScript((s) => {
      if (sessionStorage.getItem('__seeded')) return
      sessionStorage.setItem('__seeded', '1')
      localStorage.clear()
      if (s) for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
    }, seed)
    await page.goto(APP_URL)
    await page.waitForSelector('.topbar')
    if (initialMode === 'compose') {
      await openCompose(page, { assemble: autoAssemble })
    } else {
      await page.waitForSelector('[data-home-hub="true"]')
    }
    await use(page)
    expect(problems).toEqual([])
  },
})
export { expect }

/** Storage seed: the demo song open (plus a second, older score). */
export function demoSeed(): Record<string, string> {
  return {
    [`${SCORE_PREFIX}demo`]: DEMO_SONG,
    [`${SCORE_PREFIX}other`]: JSON.stringify({ ...JSON.parse(DEMO_SONG), title: 'Bài thứ hai' }),
    [LIB_KEY]: JSON.stringify({
      version: 1,
      currentId: 'demo',
      migrated: true,
      items: [
        { id: 'demo', title: 'Bài ca buổi sáng', preset: 'lop2', updatedAt: 2_000_000_000_000 },
        { id: 'other', title: 'Bài thứ hai', preset: 'lop2', updatedAt: 1_000_000_000_000 },
      ],
    }),
  }
}

export const notes = (p: Page) => p.locator('.score-svg .note')
export const playBtn = (p: Page) => p.locator('.play-btn')
export const toast = (p: Page) => p.locator('.toast')

/** Written pitches -> staff step (E4 = 0); y of a step in a system from its staff lines. */
const STEP: Record<number, number> = {
  60: -2,
  62: -1,
  64: 0,
  65: 1,
  67: 2,
  69: 3,
  71: 4,
  72: 5,
  74: 6,
  76: 7,
  79: 9,
}

/** Client point on the staff of bar `bar` at a written pitch, `fx` across the bar. */
export async function staffPoint(p: Page, bar: number, midi: number, fx = 0.5) {
  const zone = await p.locator(`[data-bar-zone="${bar}"]`).boundingBox()
  if (!zone) throw new Error(`bar ${bar} not on screen`)
  const gap = zone.height / 4
  const step = STEP[midi]
  if (step === undefined) throw new Error(`no step for ${midi}`)
  return { x: zone.x + zone.width * fx, y: zone.y + zone.height - (step * gap) / 2 }
}

/** Click the staff of a bar at a pitch (switches to Viết mode if needed, then places the dock's value). */
export async function clickStaff(p: Page, bar: number, midi: number, fx = 0.5) {
  const writeBtn = p.locator('.sv-cursor-btn[data-pointer-mode="write"]')
  if ((await writeBtn.count()) > 0 && (await writeBtn.getAttribute('aria-checked')) !== 'true') {
    await writeBtn.click()
  }
  const pt = await staffPoint(p, bar, midi, fx)
  await p.mouse.click(pt.x, pt.y)
}

/** Click a rhythm row of a bar at `fx` across the bar. */
export async function clickRow(p: Page, row: string, bar: number, fx = 0.1) {
  const writeBtn = p.locator('.sv-cursor-btn[data-pointer-mode="write"]')
  if ((await writeBtn.count()) > 0 && (await writeBtn.getAttribute('aria-checked')) !== 'true') {
    await writeBtn.click()
  }
  const z = await p.locator(`[data-row-zone="${row}:${bar}"]`).boundingBox()
  if (!z) throw new Error('row not on screen')
  await p.mouse.click(z.x + z.width * fx, z.y + z.height * 0.5)
}

/** The open score as stored (after autosave). */
export async function stored(p: Page): Promise<Record<string, unknown>> {
  return p.evaluate(
    ([libKey, prefix]) => {
      const idx = JSON.parse(localStorage.getItem(libKey as string) ?? 'null')
      return JSON.parse(localStorage.getItem(`${prefix}${idx.currentId}`) ?? 'null')
    },
    [LIB_KEY, SCORE_PREFIX],
  )
}

/** Wait until autosave wrote a score matching `pred`. */
export async function expectStored(p: Page, pred: (s: Record<string, unknown>) => boolean) {
  await expect.poll(async () => pred(await stored(p)), { timeout: 4000 }).toBe(true)
}

export const melodyBars = (s: Record<string, unknown>) =>
  (s.melody as { bars: { p: number | null; d: number; lyric?: (string | null)[] }[][] }).bars

/** All the main regions are fully inside the viewport and nothing scrolls sideways. */
export async function expectNoClipping(p: Page) {
  const vp = p.viewportSize()
  if (!vp) throw new Error('no viewport')
  for (const s of ['.topbar', '.tbx-wood-tray', '.notebook-sheet', '.play-btn']) {
    const b = await p.locator(s).first().boundingBox()
    expect(b, s).not.toBeNull()
    if (!b) continue
    expect(b.x, `${s} left`).toBeGreaterThanOrEqual(-1)
    expect(b.y, `${s} top`).toBeGreaterThanOrEqual(-1)
    expect(b.x + b.width, `${s} right`).toBeLessThanOrEqual(vp.width + 1)
    expect(b.y + b.height, `${s} bottom`).toBeLessThanOrEqual(vp.height + 1)
  }
  const overflow = await p.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.documentElement.scrollHeight > window.innerHeight + 1,
  )
  expect(overflow).toBe(false)
}
