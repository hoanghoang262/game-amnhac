import {
  clickStaff,
  DEMO_SONG,
  demoSeed,
  expect,
  LIB_KEY,
  openCompose,
  openToolboxTab,
  openTunePopover,
  playBtn,
  SCORE_PREFIX,
  test,
} from './helpers'

test.describe('V9 Wave 2C: Shortcut Isolation, Context TopBar, Master Grid, Lyrics & Percussion', () => {
  test.use({ viewport: { width: 1440, height: 900 }, seed: demoSeed() })

  test('C1.1 RED E2E: pressing 1, Delete, Ctrl+Z, Space in Thư viện leaves stored score JSON bytes 100% identical', async ({
    app: p,
  }) => {
    await p.locator('[data-mode-tab="library"]').click()
    await expect(p.locator('.lv-stage')).toBeVisible()

    // Snapshot raw stored JSON bytes of the active score in localStorage
    const beforeRaw = await p.evaluate(
      ([libKey, prefix]) => {
        const idx = JSON.parse(localStorage.getItem(libKey as string) ?? 'null')
        return localStorage.getItem(`${prefix}${idx.currentId}`)
      },
      [LIB_KEY, SCORE_PREFIX],
    )
    expect(beforeRaw).not.toBeNull()

    // Ensure focus is on body (not an input) and fire every dangerous compose shortcut
    await p.locator('.lv-stage').click({ position: { x: 12, y: 12 } })
    await p.keyboard.press('Digit1')
    await p.keyboard.press('Delete')
    await p.keyboard.press('Backspace')
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Space')
    await p.keyboard.press('KeyF')
    await p.waitForTimeout(350)

    const afterRaw = await p.evaluate(
      ([libKey, prefix]) => {
        const idx = JSON.parse(localStorage.getItem(libKey as string) ?? 'null')
        return localStorage.getItem(`${prefix}${idx.currentId}`)
      },
      [LIB_KEY, SCORE_PREFIX],
    )
    expect(afterRaw).toBe(beforeRaw)
    await expect(p.locator('.stage-overlay')).toHaveCount(0)
  })

  test('M6: single keyboard owner when [data-art-page-active="true"] suppresses Delete/Ctrl+Z/1/Space on hidden selected note', async ({
    app: p,
  }) => {
    // Select note 0:0 in Sáng tác
    const note0 = p.locator('[data-n="0:0"] .head').first()
    const box = await note0.boundingBox()
    expect(box).not.toBeNull()
    if (box) await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(p.locator('[data-n="0:0"]')).toHaveAttribute('data-selected', 'true')

    const beforeRaw = await p.evaluate(
      ([libKey, prefix]) => {
        const idx = JSON.parse(localStorage.getItem(libKey as string) ?? 'null')
        return localStorage.getItem(`${prefix}${idx.currentId}`)
      },
      [LIB_KEY, SCORE_PREFIX],
    )

    // Simulate active Art page marker (`CreativeBook` single-page Art view)
    await p.evaluate(() => {
      const el = document.createElement('div')
      el.setAttribute('data-art-page-active', 'true')
      el.id = '__v9_art_probe'
      document.body.appendChild(el)
    })

    await p.keyboard.press('Delete')
    await p.keyboard.press('Backspace')
    await p.keyboard.press('Control+z')
    await p.keyboard.press('Digit1')
    await p.keyboard.press('ArrowUp')
    await p.keyboard.press('Space')
    await p.keyboard.press('KeyF')
    await p.waitForTimeout(350)

    const afterRaw = await p.evaluate(
      ([libKey, prefix]) => {
        document.getElementById('__v9_art_probe')?.remove()
        const idx = JSON.parse(localStorage.getItem(libKey as string) ?? 'null')
        return localStorage.getItem(`${prefix}${idx.currentId}`)
      },
      [LIB_KEY, SCORE_PREFIX],
    )
    expect(afterRaw).toBe(beforeRaw)
    await expect(p.locator('.stage-overlay')).toHaveCount(0)
  })

  test('Context-Aware TopBar hides song title, Undo/Redo, Lưu and Trình chiếu outside Sáng tác and has 0 OS emojis', async ({
    app: p,
  }) => {
    const topbar = p.locator('header.topbar')
    // Compose mode: song title, Undo/Redo, Lưu, Trình chiếu all present in TopBar
    await expect(topbar.locator('.tb-title')).toBeVisible()
    await expect(topbar.getByRole('button', { name: 'Hoàn tác' })).toBeVisible()
    await expect(topbar.getByRole('button', { name: 'Làm lại' })).toBeVisible()
    await expect(topbar.locator('.tb-save-btn')).toBeVisible()
    await expect(topbar.getByRole('button', { name: 'Trình chiếu' })).toBeVisible()

    // Check zero OS emojis across all 4 modes
    const emojiRe = /\p{Emoji_Presentation}|\uFE0F|▶|↗/u

    for (const mode of ['piano', 'library', 'home', 'compose'] as const) {
      await p.locator(`[data-mode-tab="${mode}"]`).click()
      if (mode === 'piano') {
        await expect(topbar.locator('[data-context-badge="piano"]')).toHaveText(
          'Phòng Nhạc Cụ · Thực hành & Ghi nháp',
        )
      } else if (mode === 'library') {
        await expect(topbar.locator('[data-context-badge="library"]')).toHaveText(
          'Thư Viện Bài Hát & Bài Mẫu',
        )
      } else if (mode === 'home') {
        await expect(topbar.locator('.tb-brand-name')).toHaveText('Vở Nhạc Sáng Tạo')
        // Verify Section 2 elements stay 100% opacity: 1
        const sec2Opacities = await p.evaluate(() => {
          const sec2 = document.querySelector('.hh-sec-compose')
          if (!sec2) return []
          return [...sec2.querySelectorAll('.hh-stagger, .hh-reveal, .hh-staff-note-enter')].map(
            (el) => Number(getComputedStyle(el).opacity),
          )
        })
        expect(sec2Opacities.length).toBeGreaterThan(0)
        expect(sec2Opacities.every((o) => o === 1)).toBe(true)
      }

      if (mode !== 'compose') {
        await expect(topbar.locator('.tb-title')).toHaveCount(0)
        await expect(topbar.getByRole('button', { name: 'Hoàn tác' })).toHaveCount(0)
        await expect(topbar.getByRole('button', { name: 'Làm lại' })).toHaveCount(0)
        await expect(topbar.locator('.tb-save-btn')).toHaveCount(0)
        await expect(topbar.getByRole('button', { name: 'Trình chiếu' })).toHaveCount(0)
      }

      const domText = (await p.locator('body').textContent()) ?? ''
      expect(emojiRe.test(domText), `Unexpected emoji/pictographic glyph in ${mode} mode`).toBe(
        false,
      )
    }
  })

  test('PaperHeader streamliner, Nhịp & Đệm teacher popover, 3-column phraseRanges labels, clickable Câu 1 & 1-paste Vietnamese lyrics', async ({
    app: p,
  }) => {
    // Centralized 4-mode Action Bar: Chọn (default) | Viết | Xoá | Kéo
    await expect(p.locator('.sv-blank-btn')).toHaveCount(0)
    await expect(p.locator('.sv-cursor-btn[data-pointer-mode="select"] .sv-cursor-lbl')).toHaveText(
      'Chọn',
    )
    await expect(p.locator('.sv-cursor-btn[data-pointer-mode="select"]')).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(p.locator('.sv-cursor-btn[data-pointer-mode="write"] .sv-cursor-lbl')).toHaveText(
      'Viết',
    )
    await expect(p.locator('.sv-cursor-btn[data-pointer-mode="erase"] .sv-cursor-lbl')).toHaveText(
      'Xoá',
    )
    await expect(p.locator('.sv-cursor-btn[data-pointer-mode="hand"] .sv-cursor-lbl')).toHaveText(
      'Kéo',
    )

    // Compact 2-column Cài đặt popover: zero crooked wrapped text on toggle switches!
    const pop = await openTunePopover(p)
    await expect(pop.getByRole('button', { name: 'Đếm 1-2 vào nhịp' })).toBeVisible()
    await expect(pop.getByRole('button', { name: 'Tên nốt Đô Rê Mi' })).toBeVisible()
    await expect(pop.getByRole('button', { name: 'Kí hiệu bàn tay' })).toBeVisible()
    await expect(pop.getByRole('group', { name: 'Đổi giọng' })).toBeVisible()
    const switchHeights = await pop
      .locator('.sv-tune-toggle')
      .evaluateAll((els) =>
        els.map((el) => ({ h: el.getBoundingClientRect().height, sh: el.scrollHeight })),
      )
    expect(switchHeights.length).toBeGreaterThanOrEqual(8)
    for (const item of switchHeights) {
      expect(item.h).toBeLessThanOrEqual(42)
      expect(item.sh).toBeLessThanOrEqual(42)
    }

    // Enable Kodály hand signs (SGK p.22) and verify vector hand cards render below pitched notes
    await pop.getByRole('button', { name: 'Kí hiệu bàn tay' }).click()
    await p.keyboard.press('Escape')
    await expect(p.locator('.kodaly-hand-g').first()).toBeVisible()

    // Per-line flexible bar controls (+ / −) on Câu 1 and multi-music-page workbook tabs
    const cau1ZonesBefore = await p.locator('.system[data-system="0"] [data-bar-zone]').count()
    await p.locator('[data-sys-add-bar="0"]').click()
    await expect(p.locator('.system[data-system="0"] [data-bar-zone]')).toHaveCount(
      cau1ZonesBefore + 1,
    )
    await p.locator('[data-sys-remove-bar="0"]').click()
    await expect(p.locator('.system[data-system="0"] [data-bar-zone]')).toHaveCount(cau1ZonesBefore)

    // Multi-music-page add via browser-tab '+' menu opens a TRUE blank page, switch back restores song, delete removes blank page
    await p.locator('[data-book-add-menu="true"]').click()
    await p.locator('[data-book-add-music="true"]').click()
    await expect(p.locator('[data-music-page-tab]')).toHaveCount(2)
    await expect(p.locator('.sv-blank-drop')).toBeVisible()
    await p.locator('[data-music-page-tab]').first().click()
    await expect(p.locator('[data-n="0:0"] .head').first()).toBeVisible()
    await p.locator('[data-music-del]').nth(1).click()
    await expect(p.locator('[data-music-page-tab]')).toHaveCount(1)

    // Click Câu 1 plays phrase 1, clicking again stops it cleanly
    const cau1 = p.locator('.sv-phrase-btn[data-phrase-index="0"]')
    await cau1.click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await cau1.click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')

    // 1-Paste Vietnamese lyric distributor: "Đàn gà con lon ton" -> 5 syllables cleanly
    const decorTab = await openToolboxTab(p, 'decor')
    const pasteInput = decorTab.getByTestId('lyric-paste-input')
    await pasteInput.fill('Đàn gà con lon ton')
    await decorTab.getByTestId('lyric-paste-btn').click()

    const firstFiveLyrics = await p
      .locator('text.lyric[data-verse="0"]')
      .evaluateAll((els) => els.slice(0, 5).map((e) => e.textContent?.trim()))
    expect(firstFiveLyrics).toEqual(['Đàn', 'gà', 'con', 'lon', 'ton'])

    // Accidental rendering (♯, ♭, and ♮ canceling key signature) on selected note
    const notesTab = await openToolboxTab(p, 'notes')
    const n0 = p.locator('[data-n="0:0"] .head').first()
    const n0Box = await n0.boundingBox()
    expect(n0Box).not.toBeNull()
    if (n0Box) await p.mouse.click(n0Box.x + n0Box.width / 2, n0Box.y + n0Box.height / 2)
    await notesTab.getByRole('button', { name: 'Dấu thăng (♯)' }).click()
    await expect(p.locator('[data-n="0:0"] [data-acc="sharp"]')).toBeVisible()
    await notesTab.getByRole('button', { name: 'Dấu giáng (♭)' }).click()
    await expect(p.locator('[data-n="0:0"] [data-acc="flat"]')).toBeVisible()
    // Switch key signature to D major (2♯: F♯ C♯) in Khung tab so C4 with ♮ cancels the key signature and renders natural glyph!
    const buildTab = await openToolboxTab(p, 'build')
    await buildTab.getByRole('radio', { name: '2♯' }).click()
    const notesTabAfterKey = await openToolboxTab(p, 'notes')
    await notesTabAfterKey.getByRole('button', { name: 'Dấu bình (♮)' }).click()
    await expect(p.locator('[data-n="0:0"] [data-acc="natural"]')).toBeVisible()
  })
})

test.describe('V9 Master 4-Column Grid 6-bar vertical barline alignment', () => {
  test.use({ viewport: { width: 1440, height: 900 }, initialMode: 'compose' })

  test('per-line flexible bar controls (+ / −) allow 5 bars on Câu 1 AND 4 + 2 aligned Master 4-Column Grid (|bar[4].x - bar[0].x| <= 0.5px)', async ({
    app: p,
  }) => {
    await clickStaff(p, 0, 60, 0.25)
    await clickStaff(p, 0, 64, 0.75)

    // 1. Flexible single-line expansion: Câu 1 grows to 5 bars on the same line, then trims back to 4
    await p.locator('[data-sys-add-bar="0"]').click()
    await expect(p.locator('.system[data-system="0"] [data-bar-zone]')).toHaveCount(5)
    await p.locator('[data-sys-remove-bar="0"]').click()
    await expect(p.locator('.system[data-system="0"] [data-bar-zone]')).toHaveCount(4)

    // 2. Append Câu 2 (+ Thêm câu mới) and trim Câu 2 to 2 bars -> 4 + 2 (6 bars) with 0.00px vertical column alignment
    await p.getByRole('button', { name: '+ Thêm câu mới' }).click()
    await p.locator('[data-sys-remove-bar="1"]').click()
    await p.locator('[data-sys-remove-bar="1"]').click()
    await expect(p.locator('[data-bar-zone]')).toHaveCount(6)

    const bar0Box = await p.locator('[data-bar-zone="0"]').boundingBox()
    const bar4Box = await p.locator('[data-bar-zone="4"]').boundingBox()
    expect(bar0Box).not.toBeNull()
    expect(bar4Box).not.toBeNull()
    if (bar0Box && bar4Box) {
      expect(bar4Box.y).toBeGreaterThan(bar0Box.y + 40)
      expect(Math.abs(bar4Box.x - bar0Box.x)).toBeLessThanOrEqual(0.5)
      expect(Math.abs(bar4Box.width - bar0Box.width)).toBeLessThanOrEqual(0.5)
    }
  })
})

test.describe('V9 Percussion "um" rest syllable spacing', () => {
  const percSeed = (): Record<string, string> => {
    const base = JSON.parse(DEMO_SONG)
    const percSong = {
      ...base,
      title: 'Nhịp trống có dấu lặng',
      showLyrics: false,
      melody: {
        ...base.melody,
        bars: [
          [
            { p: 60, d: 4 },
            { p: 64, d: 4 },
          ],
          [
            { p: 67, d: 4 },
            { p: 64, d: 4 },
          ],
          [
            { p: 60, d: 4 },
            { p: 62, d: 4 },
          ],
          [{ p: 60, d: 8 }],
        ],
      },
      rhythm: [
        {
          id: 'r1',
          instrument: 'trong',
          bars: [
            [
              { d: 4, syllable: 'ta' },
              { d: 4, rest: true, syllable: 'um' },
            ],
            [
              { d: 4, rest: true, syllable: 'um' },
              { d: 4, syllable: 'ta' },
            ],
            [
              { d: 4, syllable: 'ta' },
              { d: 4, rest: true, syllable: 'um' },
            ],
            [{ d: 4, syllable: 'ta' }],
          ],
        },
      ],
    }
    return {
      [`${SCORE_PREFIX}perc`]: JSON.stringify(percSong),
      [LIB_KEY]: JSON.stringify({
        version: 1,
        currentId: 'perc',
        migrated: true,
        items: [
          {
            id: 'perc',
            title: percSong.title,
            preset: 'lop2',
            updatedAt: 2_000_000_000_000,
          },
        ],
      }),
    }
  }

  test.use({ viewport: { width: 1440, height: 900 }, seed: percSeed() })

  test('"um" sits cleanly below quarter-rest ink with zero overlap and clears adjacent syllables', async ({
    app: p,
  }) => {
    await openCompose(p, { assemble: false })
    const restHit = p.locator('[data-h="r1:0:1"]')
    await expect(restHit).toBeVisible()

    const restGlyphBox = await restHit.locator('[data-rest-glyph="true"] path').boundingBox()
    const umBox = await restHit.locator('text.syllable').boundingBox()
    const taBox = await p.locator('[data-h="r1:0:0"] text.syllable').boundingBox()

    expect(restGlyphBox).not.toBeNull()
    expect(umBox).not.toBeNull()
    expect(taBox).not.toBeNull()

    if (restGlyphBox && umBox && taBox) {
      // "um" text top clears quarter-rest glyph bottom with zero overlap!
      expect(umBox.y).toBeGreaterThanOrEqual(restGlyphBox.y + restGlyphBox.height - 0.5)
      // "um" text clears adjacent "ta" syllable horizontally!
      expect(umBox.x).toBeGreaterThan(taBox.x + taBox.width + 2)
    }
  })
})
