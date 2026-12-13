import {
  clickRow,
  DEMO_SONG,
  demoSeed,
  expect,
  expectStored,
  LIB_KEY,
  playBtn,
  SCORE_PREFIX,
  test,
} from './helpers'

type Rows = { id: string; bars: { d: number; rest?: true }[][] }[]

test.describe('with the demo song', () => {
  test.use({ seed: demoSeed() })

  test('Stage/TV presentation lights slim piano key visualizer cleanly while playing', async ({
    app: p,
  }) => {
    await p.getByRole('button', { name: 'Trình chiếu' }).click()
    await expect(p.locator('.stage-overlay')).toBeVisible()
    await p.locator('.stage-overlay').getByRole('button', { name: 'Phát' }).click()
    await expect(p.locator('.stage-overlay .ps-key[data-lit]').first()).toBeAttached({
      timeout: 4000,
    })
    await p.locator('.stage-overlay').getByRole('button', { name: 'Dừng' }).click()
    await p.keyboard.press('Escape')
  })

  test('rests cover their beats: no empty-beat dots behind a written rest', async ({ app: p }) => {
    await expect(p.locator('.rrow[data-row="r2"] .beat-slot')).toHaveCount(0)
  })

  test('a tap on a rhythm rest writes a hit there, even with the rest tool picked', async ({
    app: p,
  }) => {
    await p.locator('.sv-note-ribbon').getByRole('radio', { name: 'Móc đơn' }).click()
    await p.locator('.sv-note-ribbon').getByRole('button', { name: 'Dấu lặng' }).click()
    await clickRow(p, 'r2', 0, 0.06)
    await expectStored(p, (s) => {
      const first = (s.rhythm as Rows).find((r) => r.id === 'r2')?.bars[0]?.[0]
      return first?.d === 2 && !first.rest
    })
  })

  test('keyboard: Nhạc cụ piano keys respond cleanly to computer keyboard', async ({ app: p }) => {
    await p.locator('[data-mode-tab="piano"]').click()
    const keyC4 = p.locator('.fp-key[data-midi="60"]')
    await expect(keyC4).toBeVisible()
    await p.keyboard.down('KeyA')
    await expect(keyC4).toHaveAttribute('data-down', 'true')
    await p.keyboard.up('KeyA')
    await expect(keyC4).not.toHaveAttribute('data-down', 'true')
  })

  test('Space and arrows belong to a control reached by keyboard, not to playback', async ({
    app: p,
  }) => {
    const loop = p.getByRole('button', { name: 'Lặp lại' })
    await loop.focus()
    await p.keyboard.press('Space')
    await expect(loop).toHaveAttribute('aria-pressed', 'true')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    const bpm = await p.locator('.bpm').textContent()
    await p.locator('.tempo-slider').focus()
    await p.keyboard.press('ArrowRight')
    await expect(p.locator('.bpm')).toHaveText(String(Number(bpm) + 2))
    await loop.click()
    await expect(loop).toHaveAttribute('aria-pressed', 'false')
    await p.keyboard.press('Space')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await p.keyboard.press('Space')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
  })
})

test('all creative tools (Móc kép, Chấm dôi in Khác popover; Tẩy tranh & 3 themes in Lời & Vẽ -> Vẽ & Nền) are unlocked on blank score', async ({
  app: p,
}) => {
  await p.locator('.sv-nr-more-btn').click()
  await expect(p.getByRole('radio', { name: 'Móc kép' })).toBeVisible()
  await expect(p.getByRole('radio', { name: 'Nốt tròn' })).toBeVisible()
  await expect(p.getByRole('button', { name: /^Chấm dôi/ })).toBeVisible()
  await p.keyboard.press('Escape')

  await p.locator('.tbx-rail-btn[data-tbx-tab="decor"]').click()
  await p.locator('.tbx-flyout').getByRole('tab', { name: 'Vẽ & Nền' }).click()
  await expect(p.locator('.tbx-flyout').getByRole('button', { name: 'Tẩy tranh' })).toBeVisible()
  await p.locator('[data-theme-card="festival"]').click()
  await expect(p.locator('.studio-app')).toHaveAttribute('data-theme', 'festival')
})

test.describe('a broken library entry', () => {
  const longTitle = 'Bài hát rất dài của lớp hai A ba mùa xuân'
  test.use({
    seed: {
      [`${SCORE_PREFIX}demo`]: DEMO_SONG,
      [`${SCORE_PREFIX}dai`]: JSON.stringify({ ...JSON.parse(DEMO_SONG), title: longTitle }),
      [`${SCORE_PREFIX}hong`]: '{"kind":"vo-nhac-sang-tao","version":99}',
      [LIB_KEY]: JSON.stringify({
        version: 1,
        currentId: 'demo',
        migrated: true,
        items: [
          { id: 'demo', title: 'Bài ca buổi sáng', preset: 'lop2', updatedAt: 3_000_000_000_000 },
          { id: 'dai', title: longTitle, preset: 'lop2', updatedAt: 2_000_000_000_000 },
          { id: 'hong', title: 'Bài hỏng', preset: 'lop1', updatedAt: 1_000_000_000_000 },
        ],
      }),
    },
  })

  test('can still be downloaded as stored; long titles wrap instead of being cut', async ({
    app: p,
  }) => {
    await p.locator('[data-mode-tab="library"]').click()
    const broken = p.locator('.lib-item[data-broken]')
    await expect(broken).toHaveCount(1)
    const download = p.waitForEvent('download')
    await broken.getByRole('button', { name: 'Tải tệp gốc' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('bai-hong.json')
    const title = p.locator('.lib-title', { hasText: 'rất dài' })
    await expect(title).toHaveText(longTitle)
    const fits = await title.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)
    expect(fits).toBe(true)
  })
})
