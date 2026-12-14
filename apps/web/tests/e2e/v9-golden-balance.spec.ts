import { DEMO_SONG, expect, LIB_KEY, openToolboxTab, SCORE_PREFIX, test } from './helpers'

/**
 * 8-bar multi-phrase (Câu 1 + Câu 2) 2/4 song with:
 * - High upward eighth-note beams (G4–C5, A4–B4, A4–A4)
 * - 2 verses of Vietnamese lyrics
 * - 2 percussion rows (Trống + Thanh phách)
 */
function goldenComposeSeed(): Record<string, string> {
  const base = JSON.parse(DEMO_SONG)
  const song = {
    ...base,
    title: 'Vườn hoa tuổi thơ',
    timeSig: '2/4',
    pickupTicks: 0,
    verses: 2,
    showLyrics: true,
    showNoteNames: true,
    extraMelodies: [],
    melody: {
      instrument: 'piano',
      bars: [
        [
          { p: 67, d: 2, lyric: ['Nắng', 'Gió'] },
          { p: 72, d: 2, lyric: ['mai', 'mát'] },
          { p: 69, d: 2, lyric: ['lung', 'rì'] },
          { p: 71, d: 2, lyric: ['linh', 'rào'] },
        ],
        [
          { p: 69, d: 2, lyric: ['trên', 'qua'] },
          { p: 69, d: 2, lyric: ['sân', 'vườn'] },
          { p: 67, d: 4, lyric: ['trường', 'hoa'] },
        ],
        [
          { p: 65, d: 2, lyric: ['em', 'chim'] },
          { p: 72, d: 2, lyric: ['ca', 'hót'] },
          { p: 69, d: 2, lyric: ['vang', 'líu'] },
          { p: 67, d: 2, lyric: ['lên', 'lo'] },
        ],
        [{ p: 72, d: 8, lyric: ['vui', 'ca'] }],
        [
          { p: 67, d: 2, lyric: ['Đàn', 'Cầm'] },
          { p: 72, d: 2, lyric: ['em', 'tay'] },
          { p: 69, d: 2, lyric: ['ngân', 'nhau'] },
          { p: 71, d: 2, lyric: ['nga', 'múa'] },
        ],
        [
          { p: 69, d: 2, lyric: ['trong', 'hát'] },
          { p: 71, d: 2, lyric: ['nắng', 'khúc'] },
          { p: 67, d: 4, lyric: ['hồng', 'vui'] },
        ],
        [
          { p: 67, d: 2, lyric: ['bạn', 'ngàn'] },
          { p: 72, d: 2, lyric: ['bè', 'hoa'] },
          { p: 69, d: 2, lyric: ['cùng', 'đua'] },
          { p: 69, d: 2, lyric: ['hát', 'nở'] },
        ],
        [{ p: 60, d: 8, lyric: ['ca', 'tươi'] }],
      ],
    },
    rhythm: [
      {
        id: 'r-trong',
        instrument: 'trong',
        bars: Array.from({ length: 8 }, () => [
          { d: 4, syllable: 'tùng' },
          { d: 4, syllable: 'cắc' },
        ]),
      },
      {
        id: 'r-phach',
        instrument: 'thanh-phach',
        bars: Array.from({ length: 8 }, () => [
          { d: 2, syllable: 'ti' },
          { d: 2, syllable: 'ti' },
          { d: 4, syllable: 'ta' },
        ]),
      },
    ],
  }

  return {
    [`${SCORE_PREFIX}golden`]: JSON.stringify(song),
    [LIB_KEY]: JSON.stringify({
      version: 1,
      currentId: 'golden',
      migrated: true,
      items: [
        {
          id: 'golden',
          title: song.title,
          preset: 'lop2',
          updatedAt: 2_000_000_000_000,
        },
      ],
    }),
  }
}

test.describe('V9 Golden Polish — Compose Non-Overlap & Airy Spacing Geometry', () => {
  for (const [vw, vh] of [
    [1440, 900],
    [1280, 720],
    [820, 1180],
  ] as const) {
    test.describe(`${vw}x${vh}`, () => {
      test.use({ viewport: { width: vw, height: vh }, seed: goldenComposeSeed() })

      test('zero badge/phrase/bar-label/beam/clef overlaps, airy left clef margin & no .jigsaw-steps', async ({
        app: p,
      }) => {
        // 1. Verify .jigsaw-steps is gone from BuildTab (open drawer if tablet)
        if (vw >= 1024) {
          await openToolboxTab(p, 'build')
        } else {
          await p.getByRole('button', { name: 'Mở hộp công cụ' }).click()
          await expect(p.locator('.tbx-flyout[data-flyout="build"]')).toBeVisible()
        }
        await expect(p.locator('.jigsaw-steps')).toHaveCount(0)
        await expect(p.locator('.jigsaw-assemble-btn')).toBeVisible()
        if (vw < 1024) {
          await p.locator('.tbx-collapse-btn').click()
          await expect(p.locator('.tbx-flyout')).toHaveCount(0)
        }

        // Wait for systems, lane badges, phrase groups, bar triggers, beams & clefs
        const sysCount = await p.locator('.system').count()
        expect(sysCount).toBeGreaterThanOrEqual(2)
        await expect(p.locator('.sv-phrase-group')).toHaveCount(2)
        await expect(p.locator('.sv-bar-num-btn')).toHaveCount(8)
        await expect(p.locator('.sv-lane-badge')).toHaveCount(sysCount * 3)

        const metrics = await p.evaluate(() => {
          const issues: string[] = []

          // A. Every pair of .sv-lane-badge in the same system has vertical gap >= 10px
          const badgeWraps = [...document.querySelectorAll<HTMLElement>('.sv-lane-badge-wrap')]
          const bySys = new Map<string, DOMRect[]>()
          for (const wrap of badgeWraps) {
            const sysIdx = wrap.dataset.sysIndex ?? '0'
            const badge = wrap.querySelector<HTMLElement>('.sv-lane-badge')
            if (!badge) continue
            const r = badge.getBoundingClientRect()
            const list = bySys.get(sysIdx)
            if (list) list.push(r)
            else bySys.set(sysIdx, [r])
          }
          let minBadgeGap = Number.POSITIVE_INFINITY
          for (const [sysIdx, rects] of bySys) {
            rects.sort((a, b) => a.top - b.top)
            for (let i = 1; i < rects.length; i++) {
              const prev = rects[i - 1]
              const cur = rects[i]
              if (!prev || !cur) continue
              const gap = cur.top - prev.bottom
              minBadgeGap = Math.min(minBadgeGap, gap)
              if (gap < 10) {
                issues.push(
                  `sys ${sysIdx} badge[${i - 1}]->badge[${i}] gap=${gap.toFixed(1)}px (< 10px)`,
                )
              }
            }
          }

          // B. Every .sv-phrase-group and neighboring .sv-bar-num-btn in same system has horizontal gap >= 12px
          const phraseGroups = [...document.querySelectorAll<HTMLElement>('.sv-phrase-group')]
          const barBtns = [...document.querySelectorAll<HTMLElement>('.sv-bar-num-btn')]
          let minPhraseBarGap = Number.POSITIVE_INFINITY
          for (const pg of phraseGroups) {
            const sysIdx = pg.dataset.sysIndex
            const pRect = pg.getBoundingClientRect()
            const sysBars = barBtns
              .filter((b) => b.dataset.sysIndex === sysIdx)
              .map((b) => ({ el: b, r: b.getBoundingClientRect() }))
              .filter(({ r }) => r.left >= pRect.left - 2)
              .sort((a, b) => a.r.left - b.r.left)
            const neighbor = sysBars[0]
            if (neighbor) {
              const gap = neighbor.r.left - pRect.right
              minPhraseBarGap = Math.min(minPhraseBarGap, gap)
              if (gap < 12) {
                issues.push(`sys ${sysIdx} phrase->bar horizontal gap=${gap.toFixed(1)}px (< 12px)`)
              }
            }
          }

          // C. Every .sv-bar-num-btn / .sv-phrase-group bottom sits >= 6px ABOVE every .beam, .stem, and .clef in that system
          const systems = [...document.querySelectorAll<SVGGElement>('.system')]
          let minHeaderInkGap = Number.POSITIVE_INFINITY
          let beamCount = 0
          let stemCount = 0
          let clefCount = 0
          for (const sysEl of systems) {
            const sysIdx = sysEl.dataset.system ?? '0'
            const headerEls = [
              ...phraseGroups.filter((el) => el.dataset.sysIndex === sysIdx),
              ...barBtns.filter((el) => el.dataset.sysIndex === sysIdx),
            ]
            const maxHeaderBottom = Math.max(
              ...headerEls.map((el) => el.getBoundingClientRect().bottom),
            )
            const inkEls = [...sysEl.querySelectorAll<SVGElement>('.beam, .stem, .clef')]
            for (const ink of inkEls) {
              if (ink.classList.contains('beam')) beamCount++
              if (ink.classList.contains('stem')) stemCount++
              if (ink.classList.contains('clef')) clefCount++
              const ir = ink.getBoundingClientRect()
              if (ir.width === 0 && ir.height === 0) continue
              const gap = ir.top - maxHeaderBottom
              minHeaderInkGap = Math.min(minHeaderInkGap, gap)
              if (gap < 6) {
                issues.push(
                  `sys ${sysIdx} ${ink.getAttribute('class')} top=${ir.top.toFixed(1)} vs headerBottom=${maxHeaderBottom.toFixed(1)} (gap=${gap.toFixed(1)}px < 6px)`,
                )
              }
            }
          }

          // D. First system's .clef left edge is >= 14px inside .lane-band's left border
          const firstClef = document.querySelector<SVGElement>('.system[data-system="0"] .clef')
          const firstBand = document.querySelector<HTMLElement>('.phrase-card .lane-band')
          let clefLeftInset = -1
          if (firstClef && firstBand) {
            const cr = firstClef.getBoundingClientRect()
            const br = firstBand.getBoundingClientRect()
            const borderLeft = Number.parseFloat(getComputedStyle(firstBand).borderLeftWidth) || 0
            clefLeftInset = cr.left - (br.left + borderLeft)
            if (clefLeftInset < 14) {
              issues.push(`first clef inner left margin=${clefLeftInset.toFixed(1)}px (< 14px)`)
            }
          } else {
            issues.push('missing first .clef or .lane-band')
          }

          const horizOverflow = document.documentElement.scrollWidth > window.innerWidth + 1

          return {
            issues,
            minBadgeGap,
            minPhraseBarGap,
            minHeaderInkGap,
            clefLeftInset,
            beamCount,
            stemCount,
            clefCount,
            horizOverflow,
          }
        })

        expect(metrics.beamCount).toBeGreaterThanOrEqual(4)
        expect(metrics.stemCount).toBeGreaterThanOrEqual(8)
        expect(metrics.clefCount).toBeGreaterThanOrEqual(2)
        expect(metrics.horizOverflow).toBe(false)
        expect(metrics.issues, JSON.stringify(metrics, null, 2)).toEqual([])
        expect(metrics.minBadgeGap).toBeGreaterThanOrEqual(10)
        expect(metrics.minPhraseBarGap).toBeGreaterThanOrEqual(12)
        expect(metrics.minHeaderInkGap).toBeGreaterThanOrEqual(6)
        expect(metrics.clefLeftInset).toBeGreaterThanOrEqual(14)
      })
    })
  }
})

test.describe('V9 Golden Polish — Nhạc cụ Golden-Ratio Balance & Single-Line 4/4 Staff', () => {
  for (const [vw, vh] of [
    [1440, 900],
    [1280, 720],
  ] as const) {
    test.describe(`${vw}x${vh}`, () => {
      test.use({ viewport: { width: vw, height: vh }, initialMode: 'home' })

      test('wheel & score cards align flush, piano case follows Golden Ratio, 8 eighths in 4/4 stay on 1 centered line & Bộ gõ never clips', async ({
        app: p,
      }) => {
        await p.locator('[data-mode-tab="piano"]').click()
        await expect(p.locator('.full-piano')).toBeVisible()
        await expect(p.locator('.fp-wheel-card')).toBeVisible()
        await expect(p.locator('.fp-score-card')).toBeVisible()

        // 1. Flush top & bottom alignment between .fp-wheel-card and .fp-score-card (zero top-left dead hole!)
        const wheelRect = await p.locator('.fp-wheel-card').boundingBox()
        const scoreRect = await p.locator('.fp-score-card').boundingBox()
        const caseRect = await p.locator('.fp-case').boundingBox()
        expect(wheelRect).not.toBeNull()
        expect(scoreRect).not.toBeNull()
        expect(caseRect).not.toBeNull()
        if (wheelRect && scoreRect && caseRect) {
          expect(Math.abs(wheelRect.y - scoreRect.y)).toBeLessThanOrEqual(2)
          expect(
            Math.abs(wheelRect.y + wheelRect.height - (scoreRect.y + scoreRect.height)),
          ).toBeLessThanOrEqual(2)

          // 2. Golden-Ratio proportion for .fp-case height (0.26..0.36 of viewport height)
          const ratio = caseRect.height / vh
          expect(ratio, `caseHeight=${caseRect.height} / vh=${vh}`).toBeGreaterThanOrEqual(0.26)
          expect(ratio, `caseHeight=${caseRect.height} / vh=${vh}`).toBeLessThanOrEqual(0.36)
          // Case bottom stays cleanly inside viewport
          expect(caseRect.y + caseRect.height).toBeLessThanOrEqual(vh + 1)
        }

        // 3. Switch to 4/4, select eighth note, write 8 eighth notes including F#4 into Bar 1 -> stays on 1 single line & vertically centered!
        await p.getByRole('radio', { name: '4/4' }).click()
        await p.locator('[data-draft-base="2"]').click()
        for (const midi of [60, 62, 64, 65, 66, 67, 69, 72]) {
          await p.locator(`.fp-key[data-midi="${midi}"]`).click()
        }
        await expect(p.locator('[data-draft-note]')).toHaveCount(8)
        await expect(p.locator('.fp-system')).toHaveCount(1)

        const centerDelta = await p.evaluate(() => {
          const scroll = document.querySelector<HTMLElement>('.fp-score-scroll')
          const svg = document.querySelector<SVGSVGElement>('[data-draft-score-svg="true"]')
          if (!scroll || !svg) return null
          const sr = scroll.getBoundingClientRect()
          const vr = svg.getBoundingClientRect()
          const topSpace = vr.top - sr.top
          const botSpace = sr.bottom - vr.bottom
          return {
            topSpace,
            botSpace,
            diff: Math.abs(topSpace - botSpace),
            fitsInside: vr.top >= sr.top - 1 && vr.bottom <= sr.bottom + 1,
          }
        })
        expect(centerDelta).not.toBeNull()
        if (centerDelta) {
          expect(centerDelta.fitsInside).toBe(true)
          expect(centerDelta.diff, JSON.stringify(centerDelta)).toBeLessThanOrEqual(8)
        }

        // 4. Switch to Bộ gõ and confirm all 7 pads fit cleanly inside .fp-case-perc without clipping
        await p.locator('[data-instrument-tab="percussion"]').click()
        await expect(p.locator('.fp-case-perc')).toBeVisible()
        const percClip = await p.evaluate(() => {
          const box = document.querySelector<HTMLElement>('.fp-case-perc')?.getBoundingClientRect()
          if (!box) return ['missing .fp-case-perc']
          const bad: string[] = []
          for (const pad of document.querySelectorAll<HTMLElement>('.fp-perc-pad')) {
            const r = pad.getBoundingClientRect()
            if (r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.height < 52) {
              bad.push(
                `${pad.dataset.perc}: top=${r.top.toFixed(1)} bottom=${r.bottom.toFixed(1)} h=${r.height.toFixed(1)} vs case [${box.top.toFixed(1)}, ${box.bottom.toFixed(1)}]`,
              )
            }
          }
          return bad
        })
        expect(percClip).toEqual([])
      })
    })
  }

  test.describe('820x1180 tablet portrait', () => {
    test.use({ viewport: { width: 820, height: 1180 }, initialMode: 'home' })

    test('Nhạc cụ stacks cleanly on 820x1180 with zero horizontal overflow or clipping', async ({
      app: p,
    }) => {
      await p.locator('[data-mode-tab="piano"]').click()
      await expect(p.locator('.fp-wheel-card')).toBeVisible()
      await expect(p.locator('.fp-score-card')).toBeVisible()
      await expect(p.locator('.fp-case')).toBeVisible()
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      )
      expect(overflow).toBe(false)
    })
  })
})
