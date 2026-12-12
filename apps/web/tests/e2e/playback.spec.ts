import { clickStaff, demoSeed, expect, expectStored, playBtn, test } from './helpers'

test.describe('playback', () => {
  test('play lights the note and the piano key, stops by itself at the end', async ({ app: p }) => {
    await p.getByRole('radio', { name: 'Móc đơn' }).click()
    await clickStaff(p, 0, 60, 0.1)
    await clickStaff(p, 0, 64, 0.9)
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(p.locator('.dock')).toHaveAttribute('data-playing', 'true')
    await expect(p.locator('.note[data-on]').first()).toBeAttached({ timeout: 3000 })
    await expect(p.locator('.pkey[data-lit]').first()).toBeAttached()
    await expect(p.locator('.bar-hi[data-on]')).toHaveCount(1)
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false', { timeout: 8000 })
    await expect(p.locator('.note[data-on]')).toHaveCount(0)
    await expect(p.locator('.pkey[data-lit]')).toHaveCount(0)
    await expect(p.locator('.bar-hi[data-on]')).toHaveCount(0)
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })

    test('performance: the dock fades, pages turn with the music, Space stops', async ({
      app: p,
    }) => {
      await p.locator('.tempo-slider').fill('180')
      await expect(p.locator('.bpm')).toHaveText('180')
      await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '0')
      // Space belongs to a control reached by keyboard; with focus back on the page it plays
      await p.locator('.tempo-slider').blur()
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await expect(p.locator('.dock-values')).toHaveCSS('opacity', '0')
      await expect(p.locator('.sv-paper')).toHaveAttribute('data-grow', 'true')
      // a rhythm picture is part of the band (hits are drawn and played)
      await expect(p.locator('.ov-bar[data-now]')).toHaveCount(1)
      // 4 bars per page: the page turns on its own
      await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '1', { timeout: 8000 })
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
      await expect(p.locator('.dock-values')).toHaveCSS('opacity', '1')
      await expectStored(p, (s) => s.bpm === 180)
    })

    test('loop keeps playing past the end; bars picked on the overview play alone', async ({
      app: p,
    }) => {
      // pick bars 2..3 on the overview strip (drag across), then loop them
      const a = await p.locator('.ov-bar[data-bar="1"]').boundingBox()
      const b = await p.locator('.ov-bar[data-bar="2"]').boundingBox()
      if (!a || !b) throw new Error('missing')
      await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
      await p.mouse.down()
      await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 })
      await p.mouse.up()
      await expect(p.locator('.ov-bar[data-range]')).toHaveCount(2)
      await p.locator('.tempo-slider').fill('180')
      await p.getByRole('button', { name: 'Lặp lại' }).click()
      await expect(p.getByRole('button', { name: 'Lặp lại' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await playBtn(p).click()
      await expect(p.locator('.ov-bar[data-bar="1"][data-now]')).toBeAttached()
      await expect(p.locator('.ov-bar[data-bar="2"][data-now]')).toBeAttached()
      // two bars at 180 bpm take ~1.3 s: after 3 s a loop is still going, back on bar 1
      await p.waitForTimeout(3000)
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await expect(p.locator('.ov-bar[data-bar="0"][data-now]')).toHaveCount(0)
      await p.getByRole('button', { name: 'Dừng' }).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
      // clearing the range
      await p.getByRole('button', { name: 'Bỏ chọn ô nhịp' }).click()
      await expect(p.locator('.ov-bar[data-range]')).toHaveCount(0)
    })

    test('editing the notes while playing stops the band', async ({ app: p }) => {
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await p.keyboard.press('Control+z') // nothing to undo: still playing
      await p.locator('.tb-panel[data-panel="song"]').click()
      await p.locator('.side-panel').getByRole('radio', { name: 'Son trưởng' }).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    })
  })
})
