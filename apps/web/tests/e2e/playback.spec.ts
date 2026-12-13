import { clickStaff, demoSeed, expect, expectStored, playBtn, test } from './helpers'

test.describe('playback', () => {
  test('play lights notes, bar highlight, instrument chip & updates bar counter, stops cleanly at the end', async ({
    app: p,
  }) => {
    await p.keyboard.press('Shift+Digit2') // eighth
    await clickStaff(p, 0, 60, 0.1)
    await clickStaff(p, 0, 64, 0.9)
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(playBtn(p)).toBeVisible()
    await expect(p.locator('.note[data-on]').first()).toBeAttached({ timeout: 3000 })
    await expect(p.locator('[data-track-badge][data-sounding="true"]').first()).toBeAttached()
    await expect(p.locator('.bar-hi[data-on]')).toHaveCount(1)
    await expect(p.locator('.tbar-bar-counter')).toContainText('Ô 1 /')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false', { timeout: 8000 })
    await expect(p.locator('.note[data-on]')).toHaveCount(0)
    await expect(p.locator('.bar-hi[data-on]')).toHaveCount(0)
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })

    test('floating playback capsule controls tempo & metronome, Space starts/stops playback', async ({
      app: p,
    }) => {
      await p.locator('.tempo-slider').fill('180')
      await expect(p.locator('.bpm')).toHaveText('180')
      await p.locator('.tempo-slider').blur()
      const metro = p.getByRole('button', { name: 'Nhịp máy' })
      await metro.click()
      await expect(metro).toHaveAttribute('aria-pressed', 'true')
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await expect(p.locator('.bar-hi[data-on]')).toHaveCount(1, { timeout: 3000 })
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
      await expectStored(p, (s) => s.bpm === 180)
    })

    test('loop toggle keeps playing past the end until stopped', async ({ app: p }) => {
      await p.locator('.tempo-slider').fill('180')
      await p.getByRole('button', { name: 'Lặp lại' }).click()
      await expect(p.getByRole('button', { name: 'Lặp lại' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await p.waitForTimeout(1200)
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    })

    test('changing key while playing stops the band cleanly', async ({ app: p }) => {
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await p.keyboard.press('Control+z') // nothing to undo: still playing
      await p.locator('.sv-meta-chip').click()
      await p.locator('.sv-meta-pop').getByRole('radio', { name: 'Son trưởng' }).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    })
  })
})
