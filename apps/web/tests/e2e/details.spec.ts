import {
  clickRow,
  clickStaff,
  DEMO_SONG,
  demoSeed,
  expect,
  expectStored,
  LIB_KEY,
  notes,
  playBtn,
  SCORE_PREFIX,
  test,
} from './helpers'

/** Details a teacher meets in class: focus and keys, hints, panels, the slim piano, rests. */

type Rows = { id: string; bars: { d: number; rest?: true }[][] }[]

test.describe('with the demo song', () => {
  test.use({ seed: demoSeed() })

  test('a selected note never pulls the page back while the music turns it', async ({ app: p }) => {
    const head = await p.locator('[data-n="0:0"] .head').boundingBox()
    if (!head) throw new Error('no note')
    await p.mouse.click(head.x + head.width / 2, head.y + head.height / 2)
    await expect(p.locator('[data-n="0:0"]')).toHaveAttribute('data-selected', 'true')
    await p.locator('.tempo-slider').fill('180')
    await p.locator('.tempo-slider').blur()
    await p.keyboard.press('Space')
    await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '1', { timeout: 8000 })
    await p.waitForTimeout(700)
    await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '1')
    await p.keyboard.press('Space')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
  })

  test('playing: the piano rests as a slim strip of key tops that light up', async ({ app: p }) => {
    await expect(p.locator('.piano-slim')).toHaveCSS('opacity', '0')
    await playBtn(p).click()
    await expect(p.locator('.piano-slim')).toHaveCSS('opacity', '1')
    await expect(p.locator('.piano-keys')).toHaveCSS('opacity', '0')
    const box = await p.locator('.piano-slim').boundingBox()
    const vp = p.viewportSize()
    expect(box && vp && box.height >= 24 && box.height <= 28).toBe(true)
    expect(box && vp && box.y + box.height <= vp.height).toBe(true)
    await expect(p.locator('.ps-key[data-lit]').first()).toBeAttached({ timeout: 4000 })
    await playBtn(p).click()
    await expect(p.locator('.piano-keys')).toHaveCSS('opacity', '1')
  })

  test('rests cover their beats: no empty-beat dots behind a written rest', async ({ app: p }) => {
    // the clappers row is written in every bar (rest, eighth, rest, eighth)
    await expect(p.locator('.rrow[data-row="r2"] .beat-slot')).toHaveCount(0)
  })

  test('a tap on a rhythm rest writes a hit there, even with the rest tool picked', async ({
    app: p,
  }) => {
    await p.getByRole('radio', { name: 'Móc đơn' }).click()
    await p.getByRole('button', { name: 'Dấu lặng' }).click()
    await clickRow(p, 'r2', 0, 0.06)
    await expectStored(p, (s) => {
      const first = (s.rhythm as Rows).find((r) => r.id === 'r2')?.bars[0]?.[0]
      return first?.d === 2 && !first.rest
    })
  })

  test('the stage narrows beside an open panel, so the score stays in view', async ({ app: p }) => {
    await p.locator('.tb-panel[data-panel="song"]').click()
    const panel = await p.locator('aside.side-panel').boundingBox()
    await expect
      .poll(async () => {
        const paper = await p.locator('.sv-paper').boundingBox()
        return paper && panel ? paper.x + paper.width <= panel.x + 1 : false
      })
      .toBe(true)
  })

  test('Escape in a verse box saves the words and closes the panel', async ({ app: p }) => {
    await p.locator('.tb-panel[data-panel="song"]').click()
    const box = p.getByRole('textbox', { name: 'Lời 1' })
    await box.fill('la la la')
    await box.press('Escape')
    await expect(p.locator('aside.side-panel')).toHaveCount(0)
    await expectStored(p, (s) => {
      const bars = (s.melody as { bars: { lyric?: (string | null)[] }[][] }).bars
      return bars[0]?.[0]?.lyric?.[0] === 'la' && bars[0]?.[2]?.lyric?.[0] === 'la'
    })
  })

  test('keyboard: overview pages and piano keys are reachable', async ({ app: p }) => {
    await p.getByRole('button', { name: 'Trang 2' }).focus()
    await p.keyboard.press('Enter')
    await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '1')
    const key = p.locator('.pkey[tabindex="0"]')
    await key.focus()
    await expect(key).toHaveAttribute('data-midi', '60')
    await p.keyboard.press('Enter')
    await expect(p.locator('.pkey[data-midi="60"]')).toHaveAttribute('data-down', 'true')
    await p.keyboard.press('ArrowRight')
    await expect(p.locator('.pkey[data-midi="61"]')).toBeFocused()
    // arrows stayed with the piano: the score page did not move
    await expect(p.locator('.sv-canvas')).toHaveAttribute('data-page', '1')
  })
})

test.describe('keys', () => {
  test.use({ seed: demoSeed() })
  test('Space and arrows belong to a control reached by keyboard, not to playback', async ({
    app: p,
  }) => {
    const loop = p.getByRole('button', { name: 'Lặp lại' })
    await loop.focus()
    await p.keyboard.press('Space')
    await expect(loop).toHaveAttribute('aria-pressed', 'true')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    // the tempo slider keeps its arrows (one step = 2 beats per minute)
    const bpm = await p.locator('.bpm').textContent()
    await p.locator('.tempo-slider').focus()
    await p.keyboard.press('ArrowRight')
    await expect(p.locator('.bpm')).toHaveText(String(Number(bpm) + 2))
    // a button pressed with the mouse does not keep Space: it plays
    await loop.click()
    await expect(loop).toHaveAttribute('aria-pressed', 'false')
    await p.keyboard.press('Space')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await p.keyboard.press('Space')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
  })
})

test('an empty score hints where notes and words go; the hints step aside', async ({ app: p }) => {
  await expect(p.locator('.hint-head')).toHaveCount(1)
  await expect(p.locator('.hint-text').first()).toHaveText('Lời 1')
  const before = Number(await p.locator('.hint-head').getAttribute('cx'))
  await clickStaff(p, 0, 64)
  await expect(notes(p)).toHaveCount(1)
  await expect
    .poll(async () => Number(await p.locator('.hint-head').getAttribute('cx')))
    .toBeGreaterThan(before)
})

test('the dot chip shows the dotted value and only when the class may use it', async ({
  app: p,
}) => {
  // Lớp 1 has no dotted values
  await expect(p.locator('.dot-chip')).toHaveCount(0)
  await p.locator('.tb-panel[data-panel="library"]').click()
  await p.getByRole('button', { name: 'Bài mới' }).click()
  await p.locator('.preset-card[data-preset="lop3"]').click()
  await p.getByRole('radio', { name: 'Nốt đen' }).click()
  await expect(p.getByRole('button', { name: 'Chấm dôi: Nốt đen chấm' })).toBeVisible()
  await p.getByRole('radio', { name: 'Móc kép' }).click()
  await expect(p.locator('.dot-chip')).toHaveCount(0)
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
    await p.locator('.tb-panel[data-panel="library"]').click()
    const broken = p.locator('.lib-item[data-broken]')
    await expect(broken).toHaveCount(1)
    const download = p.waitForEvent('download')
    await broken.getByRole('button', { name: 'Tải tệp gốc' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('bai-hong.json')
    // the long title is shown whole: it wraps, it is never cut
    const title = p.locator('.lib-title', { hasText: 'rất dài' })
    await expect(title).toHaveText(longTitle)
    const fits = await title.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)
    expect(fits).toBe(true)
  })
})
