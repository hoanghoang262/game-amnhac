import { clickStaff, demoSeed, expect, expectStored, melodyBars, test } from './helpers'

const lyricsOf = (s: Record<string, unknown>, verse: number) =>
  melodyBars(s)
    .flat()
    .filter((n) => n.p !== null)
    .map((n) => n.lyric?.[verse] ?? '_')

test.describe('lyrics', () => {
  test('type under the notes: space moves on, Backspace in an empty box goes back', async ({
    app: p,
  }) => {
    await p.getByRole('radio', { name: 'Móc đơn' }).click()
    for (const [i, m] of [60, 62, 64, 65].entries()) await clickStaff(p, 0, m, 0.2 + i * 0.2)
    // click the lyric lane under the first note
    const head = await p.locator('[data-n="0:0"] .head').boundingBox()
    const lane = await p.locator('[data-lane="0"]').first().boundingBox()
    if (!head || !lane) throw new Error('missing')
    await p.mouse.click(head.x + head.width / 2, lane.y + lane.height / 2)
    const input = p.getByRole('textbox', { name: 'Lời 1' })
    await expect(input).toBeFocused()
    await input.pressSequentially('Kìa con bướm ')
    await expect(p.locator('text.lyric')).toHaveText(['Kìa', 'con', 'bướm'])
    await input.press('Backspace') // empty box: back to "bướm"
    await expect(input).toHaveValue('bướm')
    await input.press('Enter')
    await expect(input).toHaveCount(0)
    await expectStored(p, (s) => lyricsOf(s, 0).join(' ') === 'Kìa con bướm _')
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('a whole verse typed in the Bài panel fills one syllable per note', async ({ app: p }) => {
      await p.locator('.tb-panel[data-panel="song"]').click()
      const box = p.locator('.side-panel').getByRole('textbox', { name: 'Lời 2' })
      await expect(box).toHaveValue(/^Gió đưa hương/)
      await box.fill('La la la')
      await box.press('Enter')
      await expect(p.locator('text.lyric').filter({ hasText: 'La' }).first()).toBeVisible()
      await expectStored(p, (s) => lyricsOf(s, 1).slice(0, 4).join(' ') === 'La la la _')
      // a third verse
      await p.locator('.side-panel').getByRole('radio', { name: '3 lời' }).click()
      await expect(p.locator('.side-panel').getByRole('textbox', { name: 'Lời 3' })).toBeVisible()
      await expect(p.locator('[data-lane="2"]').first()).toBeAttached()
    })
  })
})
