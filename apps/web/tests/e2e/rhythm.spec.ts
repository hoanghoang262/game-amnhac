import {
  clickRow,
  clickStaff,
  demoSeed,
  expect,
  expectStored,
  openToolboxTab,
  openTunePopover,
  test,
} from './helpers'

type Rows = {
  id: string
  instrument: string
  bars: { d: number; rest?: true; syllable?: string }[][]
}[]
const rows = (s: Record<string, unknown>) => s.rhythm as Rows

test.describe('multi-instrument band and rhythm rows', () => {
  test('add percussion & extra melodic instrument from Ghép tray and tap rhythm beats', async ({
    app: p,
  }) => {
    // Blank V8 score starts clean with 0 percussion rows
    await expect(p.locator('.rrow')).toHaveCount(0)

    // Dedicated Nhạc cụ drawer has draggable & 1-tap instruments
    const instTab = await openToolboxTab(p, 'instruments')
    await instTab.getByRole('button', { name: 'Thêm Trống', exact: true }).click()
    await expect(p.locator('.rrow')).toHaveCount(await p.locator('.system').count())

    // Add a simultaneous extra melodic track (Sáo) and verify stacked staves + pastel lane + zero slashed hint text + focus mode toggle
    await instTab.getByRole('button', { name: 'Thêm Sáo', exact: true }).click()
    await p.keyboard.press('Escape')
    await expect(p.locator('.extra-melody-lane').first()).toBeVisible()
    await expect(p.locator('.sv-empty-track-hint')).toHaveCount(0)
    await expect(p.locator('.lane-band[data-lane-inst="sao"]').first()).toBeVisible()
    await expect(p.locator('.sv-focus-chip')).toBeVisible()
    await expect(p.locator('.sv-focus-chip')).toHaveText('Chỉ 1 dòng')

    // Tap a beat slot on bar 0
    await clickRow(p, 'r1', 0, 0.12)
    await expect(p.locator('[data-h="r1:0:0"]')).toBeVisible()
    await expectStored(
      p,
      (s) => rows(s)[0]?.bars[0]?.[0]?.d === 4 && !rows(s)[0]?.bars[0]?.[0]?.rest,
    )

    // Toggle focus mode (Chỉ 1 dòng) and back to Xem cả ban
    await p.locator('.sv-focus-chip').click()
    await expect(p.locator('.sv-focus-strip')).toBeVisible()
    await expect(p.locator('.extra-melody-lane')).toHaveCount(0)
    await p.locator('.sv-focus-all').click()
    await expect(p.locator('.extra-melody-lane').first()).toBeVisible()

    // Place a note on primary melody and verify multi-track state saved
    await clickStaff(p, 0, 67)
    await expectStored(
      p,
      (s) =>
        Array.isArray(s.extraMelodies) &&
        (s.extraMelodies as { instrument: string }[])[0]?.instrument === 'sao',
    )
  })

  test('apply a 1-tap Beat Preset from the top sheet Tốc độ · Điệu nền popover', async ({
    app: p,
  }) => {
    const pop = await openTunePopover(p)
    await pop.getByRole('radio', { name: 'Vui tươi' }).click()
    await expectStored(p, (s) => rows(s).length === 2)
    await expect(p.locator('.sv-tune-btn')).toContainText('Vui tươi')

    await pop.getByRole('radio', { name: 'Tắt' }).click()
    await expectStored(p, (s) => rows(s).length === 0)
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('"ta ti" syllables render on rhythm rows and lane badges toggle mute cleanly', async ({
      app: p,
    }) => {
      await expect(p.locator('.rrow[data-row="r1"] .syllable').first()).toHaveText('ta')
      const drumMute = p.locator('[data-track-badge="r1"] .sv-lane-mute').first()
      await drumMute.click()
      await expect(drumMute).toHaveAttribute('aria-pressed', 'true')
      await drumMute.click()
      await expect(drumMute).toHaveAttribute('aria-pressed', 'false')
    })
  })
})
