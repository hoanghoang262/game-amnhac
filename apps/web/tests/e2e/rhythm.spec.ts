import { clickRow, demoSeed, expect, expectStored, stored, test } from './helpers'

type Rows = {
  id: string
  instrument: string
  bars: { d: number; rest?: true; syllable?: string }[][]
}[]
const rows = (s: Record<string, unknown>) => s.rhythm as Rows

test.describe('rhythm rows', () => {
  test('tap a beat slot to put a hit there, tap it again to take it away', async ({ app: p }) => {
    // Lớp 1 starts with one drum row
    await expect(p.locator('.rrow')).toHaveCount(await p.locator('.system').count())
    await clickRow(p, 'r1', 0, 0.12)
    await expect(p.locator('[data-h="r1:0:0"]')).toBeVisible()
    await expectStored(
      p,
      (s) => rows(s)[0]?.bars[0]?.[0]?.d === 4 && !rows(s)[0]?.bars[0]?.[0]?.rest,
    )
    // eighth on the second beat: the gap before it becomes rests so beats stay aligned
    await p.getByRole('radio', { name: 'Móc đơn' }).click()
    await clickRow(p, 'r1', 0, 0.8)
    const sounding = (s: Record<string, unknown>) =>
      (rows(s)[0]?.bars[0] ?? []).filter((h) => !h.rest).map((h) => h.d)
    await expectStored(p, (s) => sounding(s).join(' ') === '4 2')
    await clickRow(p, 'r1', 0, 0.05)
    await expectStored(
      p,
      (s) => sounding(s).join(' ') === '2' && rows(s)[0]?.bars[0]?.[0]?.rest === true,
    )
  })

  test('add rows from the dock (three at most), change and remove them in the Bài panel', async ({
    app: p,
  }) => {
    await p.getByRole('button', { name: 'Thêm hàng gõ' }).click()
    await p
      .locator('.dock-pop')
      .getByRole('radio', { name: /Thanh phách/ })
      .click()
    await p.getByRole('button', { name: 'Thêm hàng gõ' }).click()
    await p
      .locator('.dock-pop')
      .getByRole('radio', { name: /Vỗ tay/ })
      .click()
    await expect(p.locator('.perc-chip')).toHaveCount(3)
    await expect(p.getByRole('button', { name: 'Thêm hàng gõ' })).toHaveCount(0)
    await expectStored(
      p,
      (s) =>
        rows(s)
          .map((r) => r.instrument)
          .join(',') === 'trong,thanh-phach,vo-tay',
    )

    await p.locator('.tb-panel[data-panel="song"]').click()
    const panel = p.locator('.side-panel')
    await panel.getByRole('button', { name: 'Bỏ hàng Vỗ tay' }).click()
    await expect(p.locator('.perc-chip')).toHaveCount(2)
    // change an instrument in the Âm thanh panel
    await p.locator('.tb-panel[data-panel="sound"]').click()
    await p
      .locator('.side-panel')
      .getByRole('button', { name: /Đổi nhạc cụ: Trống/ })
      .click()
    await p
      .locator('.side-panel')
      .getByRole('radio', { name: /Song loan/ })
      .click()
    await expectStored(p, (s) => rows(s)[0]?.instrument === 'song-loan')
  })

  test('drag an instrument from the dock onto the staff adds a row of it', async ({ app: p }) => {
    const chip = await p.locator('.perc-chip').first().boundingBox()
    const z = await p.locator('[data-bar-zone="1"]').boundingBox()
    if (!chip || !z) throw new Error('missing')
    await p.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2)
    await p.mouse.down()
    await p.mouse.move(chip.x + 30, chip.y - 30, { steps: 3 })
    await p.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 6 })
    await p.mouse.up()
    await expect(p.locator('.perc-chip')).toHaveCount(2)
    expect(rows(await stored(p)).length).toBeLessThanOrEqual(2)
    await expectStored(
      p,
      (s) =>
        rows(s)
          .map((r) => r.instrument)
          .join(',') === 'trong,trong',
    )
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('"ta ti" syllables can be switched on and off per row', async ({ app: p }) => {
      await expect(p.locator('.rrow[data-row="r1"] .syllable').first()).toHaveText('ta')
      await p.locator('.tb-panel[data-panel="song"]').click()
      const toggles = p.locator('.side-panel').getByRole('button', { name: 'ta ti' })
      await expect(toggles.first()).toHaveAttribute('aria-pressed', 'true')
      await toggles.first().click()
      await expect(p.locator('.rrow[data-row="r1"] .syllable')).toHaveCount(0)
      await toggles.nth(1).click()
      await expect(p.locator('.rrow[data-row="r2"] .syllable').first()).toHaveText('um')
    })
  })
})
