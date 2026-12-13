import { clickStaff, demoSeed, expect, expectStored, melodyBars, test } from './helpers'

const lyricsOf = (s: Record<string, unknown>, verse: number) =>
  melodyBars(s)
    .flat()
    .filter((n) => n.p !== null)
    .map((n) => n.lyric?.[verse] ?? '_')

test.describe('lyrics', () => {
  test('enabling Hiện lời bài hát reveals lyric lanes; space moves on and Backspace goes back', async ({
    app: p,
  }) => {
    // Blank score has ZERO lyric lanes by default
    await expect(p.locator('[data-lane]')).toHaveCount(0)

    await p.keyboard.press('Shift+Digit2') // eighth
    for (const [i, m] of [60, 62, 64, 65].entries()) {
      await clickStaff(p, 0, m, i === 0 ? 0.2 : 0.9)
    }
    await expect(p.locator('.score-svg .note')).toHaveCount(4)

    // Enable Hiện lời bài hát in Lời & Vẽ sidebar tab (Lời hát sub-tab is default)
    await p.locator('.tbx-rail-btn[data-tbx-tab="decor"]').click()
    await p.getByRole('switch', { name: 'Hiện lời bài hát' }).click()
    await p.keyboard.press('Escape')
    await expect(p.locator('.tbx-flyout')).toHaveCount(0)
    await p.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    )

    const head = await p.locator('[data-n="0:0"] .head').boundingBox()
    const lane = await p.locator('[data-lane="0"]').first().boundingBox()
    if (!head || !lane) throw new Error('missing')
    await p.mouse.click(head.x + head.width / 2, lane.y + lane.height / 2)
    const input = p.getByRole('textbox', { name: 'Lời 1' })
    await expect(input).toBeFocused()
    await input.pressSequentially('Kìa con bướm ')
    await expect(p.locator('text.lyric')).toHaveText(['Kìa', 'con', 'bướm'])
    await input.press('Backspace')
    await expect(input).toHaveValue('bướm')
    await input.press('Enter')
    await expect(input).toHaveCount(0)
    await expectStored(p, (s) => lyricsOf(s, 0).join(' ') === 'Kìa con bướm _')
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('a whole verse typed in Lời & Vẽ sidebar fills one syllable per note', async ({
      app: p,
    }) => {
      await p.locator('.tbx-rail-btn[data-tbx-tab="decor"]').click()
      const flyout = p.locator('.tbx-flyout')
      const box = flyout.getByRole('textbox', { name: 'Lời 2' })
      await expect(box).toHaveValue(/^Gió đưa hương/)
      await box.fill('La la la')
      await box.press('Enter')
      await expect(p.locator('text.lyric').filter({ hasText: 'La' }).first()).toBeVisible()
      await expectStored(p, (s) => lyricsOf(s, 1).slice(0, 4).join(' ') === 'La la la _')
      await flyout.getByRole('radio', { name: '3 lời' }).click()
      await expect(flyout.getByRole('textbox', { name: 'Lời 3' })).toBeVisible()
      await expect(p.locator('[data-lane="2"]').first()).toBeAttached()
    })
  })
})
