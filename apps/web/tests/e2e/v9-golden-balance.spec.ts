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

          // E. Airy horizontal engraving in Sáng tác: clef -> time-sig -> note1 >= 10px,
          //    Bar 1 adjacent eighth-note heads >= 12px, adjacent solfège pills >= 6px
          const firstTimeSig = document.querySelector<SVGGElement>(
            '.system[data-system="0"] .time-sig',
          )
          const bar0Heads = [
            ...document.querySelectorAll<SVGElement>(
              '.system[data-system="0"] .note[data-track="melody"][data-bar="0"] .head',
            ),
          ].map((el) => el.getBoundingClientRect())
          const bar0Pills = [
            ...document.querySelectorAll<SVGElement>(
              '.system[data-system="0"] .note[data-track="melody"][data-bar="0"] .solfege-pill-bg',
            ),
          ].map((el) => el.getBoundingClientRect())

          let clefToTimeSigGap = -1
          let timeSigToNote1Gap = -1
          let minNoteHeadGap = Number.POSITIVE_INFINITY
          let minSolfegePillGap = Number.POSITIVE_INFINITY

          if (firstClef && firstTimeSig && bar0Heads[0]) {
            const cr = firstClef.getBoundingClientRect()
            const tr = firstTimeSig.getBoundingClientRect()
            const n0 = bar0Heads[0]
            clefToTimeSigGap = tr.left - cr.right
            timeSigToNote1Gap = n0.left - tr.right
            if (clefToTimeSigGap < 10) {
              issues.push(`Sáng tác clef->timeSig gap=${clefToTimeSigGap.toFixed(1)}px (< 10px)`)
            }
            if (timeSigToNote1Gap < 10) {
              issues.push(`Sáng tác timeSig->note1 gap=${timeSigToNote1Gap.toFixed(1)}px (< 10px)`)
            }
          } else {
            issues.push('missing first .clef, .time-sig, or Bar 1 notehead in Sáng tác')
          }

          bar0Heads.sort((a, b) => a.left - b.left)
          for (let i = 1; i < bar0Heads.length; i++) {
            const prev = bar0Heads[i - 1]
            const cur = bar0Heads[i]
            if (!prev || !cur) continue
            const gap = cur.left - prev.right
            minNoteHeadGap = Math.min(minNoteHeadGap, gap)
            if (gap < 12) {
              issues.push(`Sáng tác Bar 1 head[${i - 1}]->[${i}] gap=${gap.toFixed(1)}px (< 12px)`)
            }
          }

          bar0Pills.sort((a, b) => a.left - b.left)
          for (let i = 1; i < bar0Pills.length; i++) {
            const prev = bar0Pills[i - 1]
            const cur = bar0Pills[i]
            if (!prev || !cur) continue
            const gap = cur.left - prev.right
            minSolfegePillGap = Math.min(minSolfegePillGap, gap)
            if (gap < 6) {
              issues.push(
                `Sáng tác Bar 1 solfegePill[${i - 1}]->[${i}] gap=${gap.toFixed(1)}px (< 6px)`,
              )
            }
          }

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
            clefToTimeSigGap,
            timeSigToNote1Gap,
            minNoteHeadGap,
            minSolfegePillGap,
            bar0HeadCount: bar0Heads.length,
            bar0PillCount: bar0Pills.length,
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
        expect(metrics.bar0HeadCount).toBe(4)
        expect(metrics.bar0PillCount).toBe(4)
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
        expect(metrics.clefToTimeSigGap).toBeGreaterThanOrEqual(10)
        expect(metrics.timeSigToNote1Gap).toBeGreaterThanOrEqual(10)
        expect(metrics.minNoteHeadGap).toBeGreaterThanOrEqual(12)
        expect(metrics.minSolfegePillGap).toBeGreaterThanOrEqual(6)
      })
    })
  }
})

test.describe('V9 Golden Polish — Nhạc cụ Zero-Overlap Turntable, Airy Toolbar & 2-Bar 4/4 Engraving', () => {
  for (const [vw, vh] of [
    [1440, 900],
    [1280, 720],
  ] as const) {
    test.describe(`${vw}x${vh}`, () => {
      test.use({ viewport: { width: vw, height: vh }, initialMode: 'home' })

      test('wheel captions never overlap across all 5 instruments, toolbar breathes >=7.5px, 4/4 lays out as 2 aligned airy rows & Bộ gõ never clips', async ({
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

        // 2. InstrumentWheel zero-overlap mechanical check across ALL 5 active states!
        const wheelStates: { id: string; fullName: string }[] = [
          { id: 'piano', fullName: 'Đàn Piano Cầu Vồng' },
          { id: 'xylophone', fullName: 'Mộc Cầm Gỗ' },
          { id: 'sao', fullName: 'Sáo Trúc Việt' },
          { id: 'dan-bau', fullName: 'Đàn Bầu Độc Huyền' },
          { id: 'percussion', fullName: 'Bộ Gõ Tiểu Học' },
        ]
        for (const st of wheelStates) {
          await p.locator(`[data-instrument-tab="${st.id}"]`).click()
          await expect(p.locator('.fp-wheel-showcase-name')).toHaveText(st.fullName)
          await expect
            .poll(
              async () =>
                p.evaluate(() => {
                  const card = document
                    .querySelector<HTMLElement>('.fp-wheel-card')
                    ?.getBoundingClientRect()
                  const dock = document
                    .querySelector<HTMLElement>('.fp-wheel-dock')
                    ?.getBoundingClientRect()
                  if (!card || !dock) return ['missing .fp-wheel-card or .fp-wheel-dock']

                  const boxGap = (a: DOMRect, b: DOMRect) => {
                    const dx = Math.max(a.left - b.right, b.left - a.right)
                    const dy = Math.max(a.top - b.bottom, b.top - a.bottom)
                    return Math.max(dx, dy)
                  }

                  const slots = [...document.querySelectorAll<HTMLElement>('.fp-wheel-slot')].map(
                    (slot) => {
                      const disc = slot
                        .querySelector<HTMLElement>('.fp-wheel-disc')
                        ?.getBoundingClientRect()
                      const cap = slot
                        .querySelector<HTMLElement>('.fp-wheel-caption')
                        ?.getBoundingClientRect()
                      return {
                        id: slot.dataset.instrument ?? '',
                        delta: slot.dataset.wheelSlot ?? '',
                        disc,
                        cap,
                      }
                    },
                  )

                  const issues: string[] = []
                  if (
                    dock.left < card.left - 0.5 ||
                    dock.right > card.right + 0.5 ||
                    dock.top < card.top - 0.5 ||
                    dock.bottom > card.bottom + 0.5
                  ) {
                    issues.push(
                      `dock clips outside .fp-wheel-card (dock bottom=${dock.bottom.toFixed(1)} vs card bottom=${card.bottom.toFixed(1)})`,
                    )
                  }
                  const visibleCaps = slots.filter(
                    (s) => s.cap && s.cap.width > 0 && s.cap.height > 0,
                  )
                  if (visibleCaps.length !== 4) {
                    issues.push(`expected 4 visible captions, got ${visibleCaps.length}`)
                  }
                  for (const s of visibleCaps) {
                    const c = s.cap as DOMRect
                    if (
                      c.left < card.left - 0.5 ||
                      c.right > card.right + 0.5 ||
                      c.top < card.top - 0.5 ||
                      c.bottom > card.bottom + 0.5
                    ) {
                      issues.push(`caption ${s.id}(slot ${s.delta}) clips outside .fp-wheel-card`)
                    }
                    const dockGap = boxGap(c, dock)
                    if (dockGap < 4) {
                      issues.push(
                        `caption ${s.id}(slot ${s.delta}) -> dock gap=${dockGap.toFixed(1)}px (< 4px)`,
                      )
                    }
                    for (const other of slots) {
                      if (other.id === s.id) continue
                      if (other.disc) {
                        const dg = boxGap(c, other.disc)
                        if (dg < 4) {
                          issues.push(
                            `caption ${s.id}(slot ${s.delta}) -> disc ${other.id}(slot ${other.delta}) gap=${dg.toFixed(1)}px (< 4px)`,
                          )
                        }
                      }
                      if (other.cap && other.cap.width > 0 && other.cap.height > 0) {
                        const cg = boxGap(c, other.cap)
                        if (cg < 4) {
                          issues.push(
                            `caption ${s.id}(slot ${s.delta}) -> caption ${other.id}(slot ${other.delta}) gap=${cg.toFixed(1)}px (< 4px)`,
                          )
                        }
                      }
                    }
                  }
                  return issues
                }),
              { timeout: 2500 },
            )
            .toEqual([])
        }
        // Return to Đàn piano for engraving checks
        await p.locator('[data-instrument-tab="piano"]').click()
        await expect(p.locator('.full-piano')).toHaveAttribute('data-active-surface', 'piano')

        // 3. Airy InstrumentToolbar mechanical spacing check (>=7.5px horizontal gap, >=8px row gap, 0 "+ Lặng")
        await expect(p.locator('[data-draft-step-rest]')).toHaveCount(0)
        await expect(p.locator('[data-draft-timesig-trigger="true"]')).toBeVisible()
        await expect(p.locator('[data-play-mode-trigger="true"]')).toBeVisible()

        // Verify Play Mode popover opens, switches to 'live' showing [data-live-rec-btn], then back to 'step'
        await p.locator('[data-play-mode-trigger="true"]').click()
        await expect(p.locator('[data-play-mode="live"]')).toBeVisible()
        await p.locator('[data-play-mode="live"]').click()
        await expect(p.locator('[data-live-rec-btn="true"]')).toBeVisible()
        await p.locator('[data-play-mode-trigger="true"]').click()
        await p.locator('[data-play-mode="step"]').click()
        await expect(p.locator('[data-live-rec-btn="true"]')).toHaveCount(0)

        const toolbarMetrics = await p.evaluate(() => {
          const tb = document.querySelector<HTMLElement>('.fp-score-toolbar')
          if (!tb) return { issues: ['missing .fp-score-toolbar'], count: 0, rowCount: 0 }
          const btns = [...tb.querySelectorAll<HTMLButtonElement>('button')].filter(
            (btn) => !btn.closest('.popover'),
          )
          const rects = btns
            .map((btn) => ({
              label: btn.textContent?.trim() || btn.getAttribute('aria-label') || 'btn',
              r: btn.getBoundingClientRect(),
            }))
            .filter(({ r }) => r.width > 0 && r.height > 0)

          // Group visible top-level buttons by visual row (y-center within 12px)
          const rows: { label: string; r: DOMRect }[][] = []
          for (const item of rects) {
            const cy = (item.r.top + item.r.bottom) / 2
            const match = rows.find((row) => {
              const first = row[0]
              if (!first) return false
              const rcy = (first.r.top + first.r.bottom) / 2
              return Math.abs(cy - rcy) <= 12
            })
            if (match) match.push(item)
            else rows.push([item])
          }
          rows.sort(
            (a, b) => Math.min(...a.map((x) => x.r.top)) - Math.min(...b.map((x) => x.r.top)),
          )

          const issues: string[] = []
          for (let ri = 0; ri < rows.length; ri++) {
            const row = rows[ri]
            if (!row) continue
            row.sort((a, b) => a.r.left - b.r.left)
            for (let i = 1; i < row.length; i++) {
              const prev = row[i - 1]
              const cur = row[i]
              if (!prev || !cur) continue
              const gap = cur.r.left - prev.r.right
              if (gap < 7.5) {
                issues.push(
                  `row ${ri} "${prev.label}" -> "${cur.label}" horiz gap=${gap.toFixed(1)}px (< 7.5px)`,
                )
              }
            }
            if (ri > 0) {
              const prevRow = rows[ri - 1]
              if (prevRow) {
                const prevBottom = Math.max(...prevRow.map((x) => x.r.bottom))
                const curTop = Math.min(...row.map((x) => x.r.top))
                const rowGap = curTop - prevBottom
                if (rowGap < 8) {
                  issues.push(`row ${ri - 1}->${ri} vertical gap=${rowGap.toFixed(1)}px (< 8px)`)
                }
              }
            }
          }
          return { issues, count: rects.length, rowCount: rows.length }
        })
        expect(toolbarMetrics.count).toBeGreaterThanOrEqual(13)
        expect(toolbarMetrics.issues, JSON.stringify(toolbarMetrics, null, 2)).toEqual([])

        // 4. Switch to 4/4 via popover, select eighth note, write 8 eighth notes including F#4 into Bar 1
        //    -> 4 bars render cleanly as 2 aligned airy rows of 2 wide bars (systems === 2, |bar[2].x - bar[0].x| <= 0.5)
        await p.locator('[data-draft-timesig-trigger="true"]').click()
        await p.locator('[data-draft-timesig="4/4"]').click()
        await expect(p.locator('[data-draft-timesig-trigger="true"]')).toContainText('Nhịp 4/4')

        await p.locator('[data-draft-base="2"]').click()
        for (const midi of [60, 62, 64, 65, 66, 67, 69, 72]) {
          await p.locator(`.fp-key[data-midi="${midi}"]`).click()
        }
        await expect(p.locator('[data-draft-note]')).toHaveCount(8)
        await expect(p.locator('.fp-system')).toHaveCount(2)

        const engravingMetrics = await p.evaluate(() => {
          const issues: string[] = []
          const clef = document.querySelector<SVGElement>('.fp-score-svg .fp-clef')
          const openBar = document.querySelector<SVGLineElement>('.fp-score-svg .fp-barline-open')
          const timeSig = document.querySelector<SVGGElement>('.fp-score-svg .fp-time-sig')
          const heads = [
            ...document.querySelectorAll<SVGElement>('.fp-score-svg .fp-note-head'),
          ].map((el) => el.getBoundingClientRect())
          const pills = [
            ...document.querySelectorAll<SVGElement>('.fp-score-svg .fp-solfege-pill-bg'),
          ].map((el) => el.getBoundingClientRect())

          // Check opening barline lead-in >= 8px
          let clefLeadIn = -1
          if (clef && openBar) {
            clefLeadIn = clef.getBoundingClientRect().left - openBar.getBoundingClientRect().left
            if (clefLeadIn < 8) {
              issues.push(`stage clef lead-in=${clefLeadIn.toFixed(1)}px (< 8px)`)
            }
          } else {
            issues.push('missing .fp-clef or .fp-barline-open')
          }

          // Check Bar 2 (index 2 on Line 2) aligns dead-straight under Bar 0 (index 0 on Line 1)
          const bar0 = document.querySelector<SVGGElement>('[data-draft-bar="0"]')
          const bar2 = document.querySelector<SVGGElement>('[data-draft-bar="2"]')
          let barAlignDelta = Number.POSITIVE_INFINITY
          if (bar0 && bar2) {
            const b0x = bar0.querySelector('text.fp-bar-num')?.getAttribute('x')
            const b2x = bar2.querySelector('text.fp-bar-num')?.getAttribute('x')
            if (b0x !== null && b0x !== undefined && b2x !== null && b2x !== undefined) {
              barAlignDelta = Math.abs(Number(b2x) - Number(b0x))
              if (barAlignDelta > 0.01) {
                issues.push(`bar[2].x (${b2x}) != bar[0].x (${b0x}), delta=${barAlignDelta}`)
              }
            }
          } else {
            issues.push('missing [data-draft-bar="0"] or [data-draft-bar="2"]')
          }

          // Check clef -> timeSig -> note1 >= 10px at each step
          let clefToTimeSig = -1
          let timeSigToNote1 = -1
          heads.sort((a, b) => a.left - b.left)
          if (clef && timeSig && heads[0]) {
            const cr = clef.getBoundingClientRect()
            const tr = timeSig.getBoundingClientRect()
            clefToTimeSig = tr.left - cr.right
            timeSigToNote1 = heads[0].left - tr.right
            if (clefToTimeSig < 10) {
              issues.push(`Nhạc cụ clef->timeSig gap=${clefToTimeSig.toFixed(1)}px (< 10px)`)
            }
            if (timeSigToNote1 < 10) {
              issues.push(`Nhạc cụ timeSig->note1 gap=${timeSigToNote1.toFixed(1)}px (< 10px)`)
            }
          } else {
            issues.push('missing .fp-clef, .fp-time-sig, or first .fp-note-head')
          }

          // Check adjacent eighth-note heads gap >= 12px
          let minHeadGap = Number.POSITIVE_INFINITY
          for (let i = 1; i < heads.length; i++) {
            const prev = heads[i - 1]
            const cur = heads[i]
            if (!prev || !cur) continue
            const gap = cur.left - prev.right
            minHeadGap = Math.min(minHeadGap, gap)
            if (gap < 12) {
              issues.push(`Nhạc cụ head[${i - 1}]->[${i}] gap=${gap.toFixed(1)}px (< 12px)`)
            }
          }

          // Check adjacent solfège pills gap >= 6px
          let minPillGap = Number.POSITIVE_INFINITY
          pills.sort((a, b) => a.left - b.left)
          for (let i = 1; i < pills.length; i++) {
            const prev = pills[i - 1]
            const cur = pills[i]
            if (!prev || !cur) continue
            const gap = cur.left - prev.right
            minPillGap = Math.min(minPillGap, gap)
            if (gap < 6) {
              issues.push(`Nhạc cụ solfegePill[${i - 1}]->[${i}] gap=${gap.toFixed(1)}px (< 6px)`)
            }
          }

          return {
            issues,
            clefLeadIn,
            barAlignDelta,
            clefToTimeSig,
            timeSigToNote1,
            minHeadGap,
            minPillGap,
            headCount: heads.length,
            pillCount: pills.length,
          }
        })

        expect(engravingMetrics.headCount).toBe(8)
        expect(engravingMetrics.pillCount).toBe(8)
        expect(engravingMetrics.issues, JSON.stringify(engravingMetrics, null, 2)).toEqual([])
        expect(engravingMetrics.clefLeadIn).toBeGreaterThanOrEqual(8)
        expect(engravingMetrics.barAlignDelta).toBe(0)
        expect(engravingMetrics.clefToTimeSig).toBeGreaterThanOrEqual(10)
        expect(engravingMetrics.timeSigToNote1).toBeGreaterThanOrEqual(10)
        expect(engravingMetrics.minHeadGap).toBeGreaterThanOrEqual(12)
        expect(engravingMetrics.minPillGap).toBeGreaterThanOrEqual(6)

        // 5. Switch to Bộ gõ and confirm all 7 pads fit cleanly inside .fp-case-perc without clipping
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
