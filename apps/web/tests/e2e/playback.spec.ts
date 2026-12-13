import {
  clickStaff,
  demoSeed,
  expect,
  expectStored,
  openToolboxTab,
  openTunePopover,
  playBtn,
  test,
} from './helpers'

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
    await expect(p.locator('.sv-bar-readout')).toContainText('Ô 1 /')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false', { timeout: 8000 })
    await expect(p.locator('.note[data-on]')).toHaveCount(0)
    await expect(p.locator('.bar-hi[data-on]')).toHaveCount(0)
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })

    test('top sheet Tốc độ popover controls tempo & metronome, Space starts/stops playback', async ({
      app: p,
    }) => {
      const pop = await openTunePopover(p)
      await pop.locator('.tempo-slider').fill('180')
      await expect(pop.locator('.sv-bpm-badge')).toHaveText('180 BPM')
      await pop.locator('.tempo-slider').blur()
      const metro = pop.getByRole('button', { name: 'Nhịp máy' })
      await metro.click()
      await expect(metro).toHaveAttribute('aria-pressed', 'true')
      await p.keyboard.press('Escape')
      await expect(p.locator('.sv-tune-pop')).toHaveCount(0)
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await expect(p.locator('.bar-hi[data-on]')).toHaveCount(1, { timeout: 3000 })
      await p.keyboard.press('Space')
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
      await expectStored(p, (s) => s.bpm === 180)
    })

    test('loop toggle keeps playing past the end until stopped', async ({ app: p }) => {
      const pop = await openTunePopover(p)
      await pop.locator('.tempo-slider').fill('180')
      await pop.getByRole('button', { name: 'Lặp lại' }).click()
      await expect(pop.getByRole('button', { name: 'Lặp lại' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await p.keyboard.press('Escape')
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await p.waitForTimeout(1200)
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    })

    test('changing time signature while playing stops the band cleanly', async ({ app: p }) => {
      await playBtn(p).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
      await p.keyboard.press('Control+z') // nothing to undo: still playing
      const buildTab = await openToolboxTab(p, 'build')
      await buildTab.getByRole('button', { name: 'Nhịp 3/4' }).click()
      await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    })
  })
})
