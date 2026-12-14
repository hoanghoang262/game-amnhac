import type { Page } from '@playwright/test'
import { demoSeed, expect, openCompose, playBtn, setTempo, test } from './helpers'

test.use({ seed: demoSeed() })

/** A CPU-bound probe run inside the page: best of 5 timings (ms) of a fixed amount of work. */
const probe = (p: Page): Promise<number> =>
  p.evaluate(() => {
    let best = Number.POSITIVE_INFINITY
    for (let r = 0; r < 5; r++) {
      const t0 = performance.now()
      let x = 0
      for (let i = 0; i < 4_000_000; i++) x += Math.sqrt(i) % 3
      best = Math.min(best, performance.now() + (x < 0 ? 1 : 0) - t0)
    }
    return best
  })

/** Throttled probe time over the unthrottled one, divided by the throttle rate: 1 = an idle machine. */
const LOADED_ABOVE = 1.5
const RATE = 4

interface Run {
  long: number[]
  band: { scheduled: number; late: number; worstLateMs: number }
  seen: Record<string, boolean>
  slowdown: number
}

/** One full performance (from the Play click to the last note) under CPU throttling. */
async function perform(p: Page, base: number): Promise<Run> {
  // fast tempo, so the 16 bars (4 systems, 2 rhythm rows, 2 verses) play in ~22 s
  await setTempo(p, 180)
  // let the score settle (re-layout after the tempo change)
  await p.waitForTimeout(1500)
  const slowBefore = (await probe(p)) / base / RATE
  await p.evaluate(() => {
    const w = window as unknown as {
      __long: { start: number; dur: number }[]
      __clickAt: number
      __seen: Record<string, boolean>
    }
    w.__long = []
    w.__clickAt = Number.POSITIVE_INFINITY
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__long.push({ start: e.startTime, dur: e.duration })
    }).observe({ entryTypes: ['longtask'] })
    document.querySelector('.play-btn')?.addEventListener(
      'pointerdown',
      () => {
        w.__clickAt = performance.now()
      },
      { capture: true, once: true },
    )
    // what the performance shows is recorded inside the page: the test does not query the DOM
    // while the music plays (Playwright's own polling would be measured as page work)
    w.__seen = {}
    new MutationObserver(() => {
      if (document.querySelector('[data-track-badge][data-sounding="true"]')) w.__seen.badge = true
      if (document.querySelector('.note[data-on]')) w.__seen.glow = true
      if (document.querySelector('.bar-hi[data-hi="4"][data-on]')) w.__seen.progressed = true
    }).observe(document.body, { subtree: true, attributes: true })
  })
  await playBtn(p).click({ force: true })
  await p.waitForFunction(
    () => document.querySelector('.play-btn')?.getAttribute('data-playing') === 'false',
    null,
    { polling: 1000, timeout: 60_000 },
  )
  await p.evaluate(() => new Promise((r) => setTimeout(r, 300)))
  const r = await p.evaluate(() => {
    const w = window as unknown as {
      __long: { start: number; dur: number }[]
      __clickAt: number
      __seen: Record<string, boolean>
      __vonhacBand: { scheduled: number; late: number; worstLateMs: number }
    }
    return { clickAt: w.__clickAt, all: w.__long, seen: w.__seen, band: { ...w.__vonhacBand } }
  })
  const slowAfter = (await probe(p)) / base / RATE
  return {
    long: r.all.filter((t) => t.start + t.dur >= r.clickAt).map((t) => Math.round(t.dur)),
    band: r.band,
    seen: r.seen,
    slowdown: Math.max(slowBefore, slowAfter),
  }
}

/**
 * Playback on a weak school PC (4x CPU throttling): from the click on Play to the last note, every
 * sound must be scheduled ahead of the audio clock (`late === 0`, the hard gate: a note asked for
 * a time already past would sound late), and no main-thread task may take longer than 100 ms.
 * The long-task check depends on how busy the test machine is, so it is calibrated: a CPU probe
 * runs in the page before and after, unthrottled and throttled. A failing run is repeated once;
 * if it still fails while the machine was clearly loaded during that failing run (probe more than 1.5x slower than the
 * throttle explains) the long-task check is skipped and logged. `late === 0` is never relaxed.
 */
test('no long tasks and no late notes from the Play click to the end @perf', async ({
  app: p,
  context,
}) => {
  test.setTimeout(240_000)
  const cdp = await context.newCDPSession(p)
  const base = await probe(p)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })

  const runs: Run[] = []
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await p.reload()
      await openCompose(p)
    }
    const r = await perform(p, base)
    runs.push(r)
    // the performance really happened: badges danced, notes glowed, playback progressed past system 1
    expect(r.seen).toEqual({ badge: true, glow: true, progressed: true })
    expect(r.band.scheduled).toBeGreaterThan(50)
    // the hard gate, on every run
    expect(r.band.late, JSON.stringify(r.band)).toBe(0)
    if (r.long.every((d) => d <= 100)) break
  }

  const last = runs[runs.length - 1] as Run
  const bad = last.long.filter((d) => d > 100)
  const slowdowns = runs.map((r) => Math.round(r.slowdown * 100) / 100)
  if (bad.length > 0 && last.slowdown > LOADED_ABOVE) {
    const why = `machine loaded (slowdown x${last.slowdown.toFixed(2)} of the throttle in the failing run), long tasks ${JSON.stringify(bad)} ms ignored`
    console.log(`[perf] long-task check skipped: ${why}`)
    test.info().annotations.push({ type: 'skipped long-task check', description: why })
    return
  }
  expect(bad, JSON.stringify({ runs, slowdowns })).toEqual([])
})

test('flipping Trang Nhạc <-> Trang Vẽ during playback stays within 4x throttle budget @perf', async ({
  app: p,
  context,
}) => {
  test.setTimeout(180_000)
  // Pre-create one Art page via browser-tab '+' menu and flip back to Trang Nhạc before starting throttled playback
  await p.locator('[data-book-add-menu="true"]').click()
  await p.locator('[data-book-add="true"]').click()
  await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
    'data-art-page-active',
    'true',
  )
  await p.locator('[data-book-tab="music"]').click()
  await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
    'data-art-page-active',
    'false',
  )

  const cdp = await context.newCDPSession(p)
  const base = await probe(p)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })

  await setTempo(p, 180)
  await p.waitForTimeout(1000)
  const slowBefore = (await probe(p)) / base / RATE

  await p.evaluate(() => {
    const w = window as unknown as {
      __longFlip: { start: number; dur: number }[]
      __flipStart: number
    }
    w.__longFlip = []
    w.__flipStart = performance.now()
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) w.__longFlip.push({ start: e.startTime, dur: e.duration })
    }).observe({ entryTypes: ['longtask'] })
  })

  await playBtn(p).click({ force: true })
  await p.waitForTimeout(700)
  // Flip to Art page while playback runs (ScoreView stays mounted via A1 content-visibility)
  await p.locator('[data-book-tab]:not([data-book-tab="music"])').first().click({ force: true })
  await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
    'data-art-page-active',
    'true',
  )
  await p.waitForTimeout(900)
  // Flip back to Trang Nhạc while playback is still running
  await p.locator('[data-book-tab="music"]').click({ force: true })
  await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
    'data-art-page-active',
    'false',
  )
  await p.waitForTimeout(700)
  // Stop cleanly
  await playBtn(p).click({ force: true })
  await p.waitForTimeout(300)

  const res = await p.evaluate(() => {
    const w = window as unknown as {
      __longFlip: { start: number; dur: number }[]
      __flipStart: number
      __vonhacBand: { scheduled: number; late: number; worstLateMs: number }
    }
    return {
      long: w.__longFlip
        .filter((t) => t.start + t.dur >= w.__flipStart)
        .map((t) => Math.round(t.dur)),
      band: { ...w.__vonhacBand },
    }
  })
  const slowAfter = (await probe(p)) / base / RATE
  const slowdown = Math.max(slowBefore, slowAfter)

  expect(res.band.scheduled).toBeGreaterThan(8)
  expect(res.band.late, JSON.stringify(res.band)).toBe(0)
  const bad = res.long.filter((d) => d > 100)
  if (bad.length > 0 && slowdown > LOADED_ABOVE) {
    const why = `machine loaded (slowdown x${slowdown.toFixed(2)}), flip long tasks ${JSON.stringify(bad)} ms ignored`
    console.log(`[perf] flip long-task check skipped: ${why}`)
    test.info().annotations.push({ type: 'skipped long-task check', description: why })
    return
  }
  expect(bad, JSON.stringify({ res, slowdown })).toEqual([])
})
