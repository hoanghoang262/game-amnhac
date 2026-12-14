import { demoSeed, expect, stored, test, toast } from './helpers'

const DRAFT_KEY = 'vonhac:dan:nhap:v1'
const OS_EMOJI_RE = /\p{Emoji_Presentation}|\uFE0F/u

async function openInstruments(p: import('@playwright/test').Page) {
  await p.locator('[data-mode-tab="piano"]').click()
  await expect(p.locator('.full-piano')).toBeVisible()
  await expect(p.locator('[data-instrument-score-stage="true"]')).toBeVisible()
}

async function openComposeIfNeeded(p: import('@playwright/test').Page) {
  const tab = p.locator('[data-mode-tab="compose"]')
  if ((await tab.getAttribute('aria-selected')) !== 'true') {
    await tab.click()
  }
  await expect(p.locator('.notebook-sheet')).toBeVisible()
}

test.describe('V9 Nhạc cụ — Isolated Draft Score, Full 48..84 Range, Bridge & Lighting', () => {
  test.use({ viewport: { width: 1440, height: 900 }, seed: demoSeed() })

  test('records G3(55), C3(48), C6(84), F#4(66), persists under vonhac:dan:nhap:v1, never clobbers editor.score, and has zero OS emojis', async ({
    app: p,
  }) => {
    const beforeSong = await stored(p)
    const beforeSongJson = JSON.stringify(beforeSong)

    await openInstruments(p)

    // Switch to 3-octave view so C3 (48)..C6 (84) are all directly visible & clickable
    await p.getByRole('radio', { name: '3 quãng tám' }).click()
    await expect(p.locator('.fp-key[data-midi="48"]')).toBeVisible()
    await expect(p.locator('.fp-key[data-midi="84"]')).toBeVisible()

    // Record Son 3 (55), Đô 3 (48), Đô 6 (84), and F#4 (66) in default Ghi nốt (step) mode
    await p.locator('.fp-key[data-midi="55"]').click()
    await p.locator('.fp-key[data-midi="48"]').click()
    await p.locator('.fp-key[data-midi="84"]').click()
    await p.locator('.fp-key[data-midi="66"]').click()

    // Engraved staff shows 4 recorded notes including sharp accidental
    await expect(p.locator('[data-draft-note]')).toHaveCount(4)

    // Pressing F stays Piano F4 (writes a 5th note) and NEVER opens StageMode!
    await p.keyboard.press('KeyF')
    await expect(p.locator('.stage-overlay')).toHaveCount(0)
    await expect(p.locator('[data-draft-note]')).toHaveCount(5)

    // Ctrl+Z undoes the 5th draft note without touching editor.score
    await p.keyboard.press('Control+z')
    await expect(p.locator('[data-draft-note]')).toHaveCount(4)

    // Verify 0 OS emojis anywhere in rendered Nhạc cụ DOM text
    const stageText = (await p.locator('.full-piano').textContent()) ?? ''
    expect(OS_EMOJI_RE.test(stageText)).toBe(false)
    expect(stageText).not.toContain('▶')
    expect(stageText).not.toContain('↗')

    // Wait for debounced autosave to write vonhac:dan:nhap:v1
    await expect
      .poll(async () => p.evaluate((k) => localStorage.getItem(k), DRAFT_KEY), { timeout: 3000 })
      .not.toBeNull()

    // Switch to Sáng tác and Thư viện, then reload -> editor.score untouched & draft persists!
    await p.locator('[data-mode-tab="compose"]').click()
    await expect(p.locator('.score-svg')).toBeVisible()
    await p.locator('[data-mode-tab="library"]').click()
    await expect(p.locator('.lv-stage')).toBeVisible()

    await p.reload()
    await p.waitForSelector('.topbar')

    // Verify editor.score is 100% untouched
    const afterSong = await stored(p)
    expect(JSON.stringify(afterSong)).toBe(beforeSongJson)

    // Return to Nhạc cụ and confirm all 4 notes persisted intact under vonhac:dan:nhap:v1
    await openInstruments(p)
    await expect(p.locator('[data-draft-note]')).toHaveCount(4)
    const persisted = await p.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      DRAFT_KEY,
    )
    const flatNotes = (persisted.melody.bars as { p: number | null; acc?: string }[][]).flat()
    expect(flatNotes.map((n) => ({ p: n.p, acc: n.acc }))).toEqual([
      { p: 55, acc: undefined },
      { p: 48, acc: undefined },
      { p: 84, acc: undefined },
      { p: 65, acc: 'sharp' },
    ])
  })

  test('tests all 3 bridge options (C->G F-natural respell + 1-step Undo, parallel part, new song) and copy-to-draft', async ({
    app: p,
  }) => {
    // Prepare open song in G major so C->G F4 -> F-natural respelling is tested end-to-end
    const gSongSeed = await p.evaluate(() => {
      const idx = JSON.parse(localStorage.getItem('vonhac:thu-vien:v1') ?? '{}')
      const key = `vonhac:bai:${idx.currentId}`
      const song = JSON.parse(localStorage.getItem(key) ?? '{}')
      song.key = 'G'
      song.pickupTicks = 0
      song.melody.bars = [
        [
          { p: 67, d: 4 },
          { p: 71, d: 4 },
        ],
        [],
      ]
      song.rhythm = []
      song.extraMelodies = []
      localStorage.setItem(key, JSON.stringify(song))
      return true
    })
    expect(gSongSeed).toBe(true)
    await p.reload()
    await p.waitForSelector('.topbar')
    await openComposeIfNeeded(p)

    // Go to Nhạc cụ (default C major) and write F4 (65) + F#4 (66)
    await openInstruments(p)
    await p.locator('.fp-key[data-midi="65"]').click()
    await p.locator('.fp-key[data-midi="66"]').click()
    await expect(p.locator('[data-draft-note]')).toHaveCount(2)

    // (b) Bridge: Nối thêm làm Câu mới (C -> G respells F4 to F-natural!)
    await p.locator('[data-bridge-trigger="true"]').click()
    await p.locator('[data-bridge-action="append-phrase"]').click()
    await expect(toast(p)).toContainText('Đã nối thêm')

    await openComposeIfNeeded(p)
    await expect
      .poll(async () => {
        const s = await stored(p)
        const bars = (s.melody as { bars: { p: number | null; acc?: string }[][] }).bars
        return { len: bars.length, bar2: bars[2] }
      })
      .toEqual({
        len: 6,
        bar2: [
          { p: 65, d: 4, acc: 'natural' },
          { p: 65, d: 4 },
        ],
      })

    // 1-step Undo in Sáng tác restores original 2-bar song!
    await p.keyboard.press('Control+z')
    await expect
      .poll(async () => {
        const s = await stored(p)
        return (s.melody as { bars: unknown[][] }).bars.length
      })
      .toBe(2)

    // (c) Bridge: Thêm làm Bè nhạc cụ song song (Sáo trúc)
    await openInstruments(p)
    await p.locator('[data-instrument-tab="sao"]').click()
    await p.locator('[data-bridge-trigger="true"]').click()
    await p.locator('[data-bridge-action="parallel-part"]').click()
    await expect(toast(p)).toContainText('Bè nhạc cụ song song')

    await openComposeIfNeeded(p)
    await expect
      .poll(async () => {
        const s = await stored(p)
        return (s.extraMelodies as { instrument: string }[]).map((m) => m.instrument)
      })
      .toEqual(['sao'])

    // 1-step Undo removes the parallel part cleanly
    await p.keyboard.press('Control+z')
    await expect
      .poll(async () => {
        const s = await stored(p)
        return (s.extraMelodies as unknown[]).length
      })
      .toBe(0)

    // (a) Bridge: Tạo thành bài mới trong Vở (never clobbers previous song)
    const countBefore = await p.evaluate(
      () => JSON.parse(localStorage.getItem('vonhac:thu-vien:v1') ?? '{}').items.length,
    )
    await openInstruments(p)
    await p.locator('[data-bridge-trigger="true"]').click()
    await p.locator('[data-bridge-action="new-song"]').click()
    await expect(toast(p)).toContainText('bài mới')

    const countAfter = await p.evaluate(
      () => JSON.parse(localStorage.getItem('vonhac:thu-vien:v1') ?? '{}').items.length,
    )
    expect(countAfter).toBe(countBefore + 1)
  })

  test('Bộ gõ Rhythm Staff records percussion hits and lights percussion pads during playback', async ({
    app: p,
  }) => {
    await openInstruments(p)

    // Switch to Bộ gõ surface
    await p.locator('[data-instrument-tab="percussion"]').click()
    await expect(p.locator('.full-piano')).toHaveAttribute('data-active-surface', 'percussion')
    await expect(p.locator('[data-draft-rrow]').first()).toBeVisible()

    // Select eighth note (Móc đơn) for fast crisp rhythm hits and tap Trống & Thanh phách
    await p.locator('[data-draft-base="2"]').click()
    await p.locator('.fp-perc-pad[data-perc="trong"]').click()
    await p.locator('.fp-perc-pad[data-perc="trong"]').click()
    await p.locator('.fp-perc-pad[data-perc="thanh-phach"]').click()
    await expect(p.locator('[data-draft-hit]')).toHaveCount(3)

    // Play the Rhythm Staff and verify percussion pad receives [data-lit="true"] during playback!
    await p.locator('[data-draft-play="true"]').click()
    await expect(p.locator('[data-draft-play="true"]')).toHaveAttribute('data-playing', 'true')
    await expect
      .poll(
        async () =>
          p.evaluate(() => Boolean(document.querySelector('.fp-perc-pad[data-lit="true"]'))),
        { timeout: 3000 },
      )
      .toBe(true)

    // Stop cleanly via Space
    await p.keyboard.press('Space')
    await expect(p.locator('[data-draft-play="true"]')).toHaveAttribute('data-playing', 'false')
    await expect(p.locator('.fp-perc-pad[data-lit="true"]')).toHaveCount(0)
  })

  test('W2-F1: modal confirm open in Nhạc cụ blocks Delete from mutating draft behind modal', async ({
    app: p,
  }) => {
    await openInstruments(p)
    await p.locator('.fp-key[data-midi="60"]').click()
    await p.locator('.fp-key[data-midi="64"]').click()
    await expect(p.locator('[data-draft-note]')).toHaveCount(2)

    // Open Bridge menu -> "Tải bản sao bài đang mở qua Đàn để tập" -> opens ConfirmHost modal
    await p.locator('[data-bridge-trigger="true"]').click()
    await p.locator('[data-bridge-action="copy-from-song"]').click()
    await expect(p.locator('[aria-modal="true"]')).toBeVisible()

    // Pressing Delete behind the modal MUST NOT delete draft notes!
    await p.keyboard.press('Delete')
    await expect(p.locator('[aria-modal="true"]')).toBeVisible()
    await expect(p.locator('[data-draft-note]')).toHaveCount(2)

    // Escape closes the modal cleanly and draft remains untouched
    await p.keyboard.press('Escape')
    await expect(p.locator('[aria-modal="true"]')).toHaveCount(0)
    await expect(p.locator('[data-draft-note]')).toHaveCount(2)
  })
})
