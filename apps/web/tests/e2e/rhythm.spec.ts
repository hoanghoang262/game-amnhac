import { clickRow, clickStaff, demoSeed, expect, expectStored, test } from './helpers'

type Rows = {
  id: string
  instrument: string
  bars: { d: number; rest?: true; syllable?: string }[][]
}[]
const rows = (s: Record<string, unknown>) => s.rhythm as Rows

test.describe('multi-instrument band and rhythm rows', () => {
  test('add percussion & extra melodic instrument from + Thêm nhạc cụ and tap rhythm beats', async ({
    app: p,
  }) => {
    // Blank V5 score starts clean with 0 percussion rows
    await expect(p.locator('.rrow')).toHaveCount(0)

    // Add Trống via + Thêm nhạc cụ on paper header
    await p.locator('.sv-add-band-btn').click()
    await p.locator('.sv-add-pop').getByRole('button', { name: 'Trống', exact: true }).click()
    await expect(p.locator('.rrow')).toHaveCount(await p.locator('.system').count())

    // Tap a beat slot on bar 0
    await clickRow(p, 'r1', 0, 0.12)
    await expect(p.locator('[data-h="r1:0:0"]')).toBeVisible()
    await expectStored(
      p,
      (s) => rows(s)[0]?.bars[0]?.[0]?.d === 4 && !rows(s)[0]?.bars[0]?.[0]?.rest,
    )

    // Add a simultaneous extra melodic track (Sáo) and verify stacked staves + focus mode toggle
    await p.locator('.sv-add-band-btn').click()
    await p.locator('.sv-add-pop').getByRole('button', { name: 'Sáo', exact: true }).click()
    await expect(p.locator('.extra-melody-lane').first()).toBeVisible()
    await expect(p.locator('.sv-focus-chip')).toBeVisible()

    // Toggle focus mode (Tập trung) and back to Cả ban nhạc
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

  test('apply a 1-tap Beat Preset and Motif Lego from the Ghép mẫu sidebar tab', async ({
    app: p,
  }) => {
    await p.locator('.tbx-rail-btn[data-tbx-tab="patterns"]').click()
    await p
      .locator('.tbx-flyout')
      .getByRole('button', { name: /Vui tươi/ })
      .click()
    await expectStored(p, (s) => rows(s).length === 2)

    await p
      .locator('.tbx-flyout')
      .getByRole('tab', { name: /Câu nhạc/ })
      .click()
    await p.locator('.tbx-flyout').locator('.cb-motif-card').first().click()
    await expectStored(p, (s) => ((s.melody as { bars: unknown[][] }).bars[0]?.length ?? 0) > 0)
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('"ta ti" syllables can be switched on and off per row in Ban nhạc flyout', async ({
      app: p,
    }) => {
      await expect(p.locator('.rrow[data-row="r1"] .syllable').first()).toHaveText('ta')
      await p.locator('.tbx-rail-btn[data-tbx-tab="band"]').click()
      const toggles = p.locator('.tbx-flyout').getByRole('button', { name: 'ta ti' })
      await expect(toggles.first()).toHaveAttribute('aria-pressed', 'true')
      await toggles.first().click()
      await expect(p.locator('.rrow[data-row="r1"] .syllable')).toHaveCount(0)
      await toggles.nth(1).click()
      await expect(p.locator('.rrow[data-row="r2"] .syllable').first()).toHaveText('um')
    })
  })
})
