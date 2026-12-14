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

          // A1. Every .sv-lane-badge top, bottom, and right seam matches its .lane-band (100% Unified Aligned Track Rows!)
          const badges = [...document.querySelectorAll<HTMLElement>('.sv-lane-badge')]
          const bySys = new Map<string, DOMRect[]>()
          let maxBadgeBandTopDelta = 0
          let maxBadgeBandBottomDelta = 0
          let maxSeamGap = 0
          for (const badge of badges) {
            const sysIdx = badge.dataset.sysBadge ?? '0'
            const trackId = badge.dataset.laneBadgeTrack ?? ''
            const br = badge.getBoundingClientRect()
            const list = bySys.get(sysIdx)
            if (list) list.push(br)
            else bySys.set(sysIdx, [br])

            const band = document.querySelector<HTMLElement>(
              `.lane-band[data-band-sys="${sysIdx}"][data-band-track="${trackId}"]`,
            )
            if (!band) {
              issues.push(`sys ${sysIdx} track ${trackId}: missing paired .lane-band`)
              continue
            }
            const lr = band.getBoundingClientRect()
            const dTop = Math.abs(br.top - lr.top)
            const dBot = Math.abs(br.bottom - lr.bottom)
            const dSeam = Math.abs(br.right - lr.left)
            maxBadgeBandTopDelta = Math.max(maxBadgeBandTopDelta, dTop)
            maxBadgeBandBottomDelta = Math.max(maxBadgeBandBottomDelta, dBot)
            maxSeamGap = Math.max(maxSeamGap, dSeam)
            if (dTop > 2) {
              issues.push(
                `sys ${sysIdx} track ${trackId} top mismatch: badge=${br.top.toFixed(1)} band=${lr.top.toFixed(1)} (Δ=${dTop.toFixed(1)}px > 2px)`,
              )
            }
            if (dBot > 2) {
              issues.push(
                `sys ${sysIdx} track ${trackId} bottom mismatch: badge=${br.bottom.toFixed(1)} band=${lr.bottom.toFixed(1)} (Δ=${dBot.toFixed(1)}px > 2px)`,
              )
            }
            if (dSeam > 1.5) {
              issues.push(
                `sys ${sysIdx} track ${trackId} seam mismatch: badge.right=${br.right.toFixed(1)} band.left=${lr.left.toFixed(1)} (Δ=${dSeam.toFixed(1)}px > 1.5px)`,
              )
            }
          }

          // A2. Every pair of track rows in the same system has vertical gap >= 6px (0px overlap!)
          let minRowGap = Number.POSITIVE_INFINITY
          for (const [sysIdx, rects] of bySys) {
            rects.sort((a, b) => a.top - b.top)
            for (let i = 1; i < rects.length; i++) {
              const prev = rects[i - 1]
              const cur = rects[i]
              if (!prev || !cur) continue
              const gap = cur.top - prev.bottom
              minRowGap = Math.min(minRowGap, gap)
              if (gap < 6) {
                issues.push(
                  `sys ${sysIdx} track[${i - 1}]->track[${i}] gap=${gap.toFixed(1)}px (< 6px)`,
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
          //    AND every lyric sits strictly inside primary melody .lane-band (bottom <= band.bottom - 3)
          //    AND every percussion syllable sits strictly inside its .rrow-band (bottom <= band.bottom - 3)
          const systems = [...document.querySelectorAll<SVGGElement>('.system')]
          let minHeaderInkGap = Number.POSITIVE_INFINITY
          let minLyricBottomPad = Number.POSITIVE_INFINITY
          let minSyllableBottomPad = Number.POSITIVE_INFINITY
          let beamCount = 0
          let stemCount = 0
          let clefCount = 0
          let lyricCount = 0
          let syllableCount = 0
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

            // Lyrics inside primary melody .lane-band
            const pianoBand = document.querySelector<HTMLElement>(
              `.lane-band[data-band-sys="${sysIdx}"][data-band-track="melody"]`,
            )
            if (pianoBand) {
              const pbr = pianoBand.getBoundingClientRect()
              for (const ly of sysEl.querySelectorAll<SVGTextElement>('text.lyric')) {
                lyricCount++
                const lr = ly.getBoundingClientRect()
                const pad = pbr.bottom - lr.bottom
                minLyricBottomPad = Math.min(minLyricBottomPad, pad)
                if (pad < 3) {
                  issues.push(
                    `sys ${sysIdx} lyric "${ly.textContent}" bottom=${lr.bottom.toFixed(1)} vs pianoBand.bottom=${pbr.bottom.toFixed(1)} (pad=${pad.toFixed(1)}px < 3px)`,
                  )
                }
              }
            } else {
              issues.push(`sys ${sysIdx}: missing primary melody .lane-band`)
            }

            // Percussion syllables strictly inside their .rrow-band
            for (const rrow of sysEl.querySelectorAll<SVGGElement>('.rrow')) {
              const rowId = rrow.dataset.row ?? ''
              const rband = document.querySelector<HTMLElement>(
                `.lane-band[data-band-sys="${sysIdx}"][data-band-track="${rowId}"]`,
              )
              if (!rband) {
                issues.push(`sys ${sysIdx} rrow ${rowId}: missing .rrow-band`)
                continue
              }
              const rbr = rband.getBoundingClientRect()
              for (const syl of rrow.querySelectorAll<SVGTextElement>('text.syllable')) {
                syllableCount++
                const sr = syl.getBoundingClientRect()
                const pad = rbr.bottom - sr.bottom
                minSyllableBottomPad = Math.min(minSyllableBottomPad, pad)
                if (pad < 3) {
                  issues.push(
                    `sys ${sysIdx} row ${rowId} syllable "${syl.textContent}" bottom=${sr.bottom.toFixed(1)} vs rrowBand.bottom=${rbr.bottom.toFixed(1)} (pad=${pad.toFixed(1)}px < 3px)`,
                  )
                }
              }
            }
          }

          // D. First system's .clef left edge is >= 30px right of Left Track Header divider AND >= 8px right of opening staff barline (|══ 𝄞)
          const firstClef = document.querySelector<SVGElement>('.system[data-system="0"] .clef')
          const firstOpenBar = document.querySelector<SVGLineElement>(
            '.system[data-system="0"] .staff-open-barline',
          )
          const firstBand = document.querySelector<HTMLElement>(
            '.lane-band[data-band-sys="0"][data-band-track="melody"]',
          )
          let clefLeftInset = -1
          let clefLeadIn = -1
          if (firstClef && firstBand && firstOpenBar) {
            const cr = firstClef.getBoundingClientRect()
            const br = firstBand.getBoundingClientRect()
            const obr = firstOpenBar.getBoundingClientRect()
            clefLeftInset = cr.left - br.left
            clefLeadIn = cr.left - obr.left
            if (clefLeftInset < 30) {
              issues.push(`first clef divider inset=${clefLeftInset.toFixed(1)}px (< 30px)`)
            }
            if (clefLeadIn < 8) {
              issues.push(`first clef staff lead-in=${clefLeadIn.toFixed(1)}px (< 8px)`)
            }
          } else {
            issues.push('missing first .clef, .staff-open-barline, or .lane-band')
          }

          const bracketCount = document.querySelectorAll('.ensemble-bracket').length
          const horizOverflow = document.documentElement.scrollWidth > window.innerWidth + 1

          return {
            issues,
            maxBadgeBandTopDelta,
            maxBadgeBandBottomDelta,
            maxSeamGap,
            minRowGap,
            minPhraseBarGap,
            minHeaderInkGap,
            minLyricBottomPad,
            minSyllableBottomPad,
            clefLeftInset,
            clefLeadIn,
            beamCount,
            stemCount,
            clefCount,
            lyricCount,
            syllableCount,
            bracketCount,
            horizOverflow,
          }
        })

        expect(metrics.beamCount).toBeGreaterThanOrEqual(4)
        expect(metrics.stemCount).toBeGreaterThanOrEqual(8)
        expect(metrics.clefCount).toBeGreaterThanOrEqual(2)
        expect(metrics.lyricCount).toBeGreaterThanOrEqual(16)
        expect(metrics.syllableCount).toBeGreaterThanOrEqual(16)
        expect(metrics.bracketCount).toBe(0)
        expect(metrics.horizOverflow).toBe(false)
        expect(metrics.issues, JSON.stringify(metrics, null, 2)).toEqual([])
        expect(metrics.maxBadgeBandTopDelta).toBeLessThanOrEqual(2)
        expect(metrics.maxBadgeBandBottomDelta).toBeLessThanOrEqual(2)
        expect(metrics.maxSeamGap).toBeLessThanOrEqual(1.5)
        expect(metrics.minRowGap).toBeGreaterThanOrEqual(6)
        expect(metrics.minPhraseBarGap).toBeGreaterThanOrEqual(12)
        expect(metrics.minHeaderInkGap).toBeGreaterThanOrEqual(6)
        expect(metrics.minLyricBottomPad).toBeGreaterThanOrEqual(3)
        expect(metrics.minSyllableBottomPad).toBeGreaterThanOrEqual(3)
        expect(metrics.clefLeftInset).toBeGreaterThanOrEqual(30)
        expect(metrics.clefLeadIn).toBeGreaterThanOrEqual(8)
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

        // 1. Flush top/bottom between .fp-wheel-card & .fp-score-card AND 0.00px flush left/right edges with .fp-case!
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

          // 100% flush left & right outer edges between top stage row and bottom piano case
          expect(Math.abs(wheelRect.x - caseRect.x)).toBeLessThanOrEqual(1.5)
          expect(
            Math.abs(scoreRect.x + scoreRect.width - (caseRect.x + caseRect.width)),
          ).toBeLessThanOrEqual(1.5)

          // Comfortable studio workspace fill (no giant empty moat at top or bottom!)
          expect(wheelRect.y - 66).toBeLessThanOrEqual(28)
          expect(vh - (caseRect.y + caseRect.height)).toBeLessThanOrEqual(28)
          // Case stays cleanly inside viewport
          expect(caseRect.y + caseRect.height).toBeLessThanOrEqual(vh + 1)
        }

        // 2. Opening staff barline starts >= 8px left of Treble Clef (|══ 𝄞 lead-in)
        const stageClefLeadIn = await p.evaluate(() => {
          const clef = document.querySelector<SVGElement>('.fp-score-svg .fp-clef')
          const openBar = document.querySelector<SVGLineElement>('.fp-score-svg .fp-barline-open')
          if (!clef || !openBar) return -1
          return clef.getBoundingClientRect().left - openBar.getBoundingClientRect().left
        })
        expect(stageClefLeadIn).toBeGreaterThanOrEqual(8)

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
