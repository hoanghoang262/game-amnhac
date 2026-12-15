import {
  clickStaff,
  demoSeed,
  expect,
  openToolboxTab,
  openTunePopover,
  playBtn,
  setTempo,
  test,
} from './helpers'

test.describe('V8 Trang chủ (Living 100vh HomeHub)', () => {
  test.use({ viewport: { width: 1366, height: 768 }, initialMode: 'home' })

  test('launches on Trang chủ with 66px TopBar, unclipped logo, radiant hero logo, exact school/teacher identity, interactive actors, 3 sections & external portal link', async ({
    app: p,
  }) => {
    // Default launch mode is Trang chủ
    await expect(p.locator('[data-mode-tab="home"]')).toHaveAttribute('aria-selected', 'true')
    await expect(p.locator('[data-home-hub="true"]')).toBeVisible()

    // 66px TopBar & unclipped mascot button (>= 50px, y >= 0)
    const topbarBox = await p.locator('.topbar').boundingBox()
    expect(topbarBox).not.toBeNull()
    if (topbarBox) {
      expect(topbarBox.height).toBeGreaterThanOrEqual(64)
      expect(topbarBox.height).toBeLessThanOrEqual(68)
    }

    const mascotBtnBox = await p.locator('.tb-mascot-btn').boundingBox()
    expect(mascotBtnBox).not.toBeNull()
    if (mascotBtnBox) {
      expect(mascotBtnBox.y).toBeGreaterThanOrEqual(0)
      expect(mascotBtnBox.height).toBeGreaterThanOrEqual(50)
    }

    // Radiant hero logo >= 110px
    const heroLogoBox = await p.locator('.hh-logo-img').boundingBox()
    expect(heroLogoBox).not.toBeNull()
    if (heroLogoBox) {
      expect(heroLogoBox.width).toBeGreaterThanOrEqual(110)
      expect(heroLogoBox.height).toBeGreaterThanOrEqual(110)
    }

    // Exact school & teacher identity — ZERO "An Lão", ZERO "Cô Nguyễn Thị Thúy"
    const bodyText = (await p.locator('body').textContent()) ?? ''
    expect(bodyText).toContain('Trường Tiểu học Lê Chân')
    expect(bodyText).toContain('Giáo viên: Nguyễn Thị Thúy')
    expect(bodyText).not.toContain('An Lão')
    expect(bodyText).not.toContain('Cô Nguyễn Thị Thúy')

    // Interactive logo character & Note Pet clicks update live speech bubble
    const speechEl = p.locator('.hh-speech-text')
    const initialSpeech = (await speechEl.textContent()) ?? ''
    await p.locator('.hh-char-actor').first().click()
    await expect(speechEl).not.toHaveText(initialSpeech)
    const afterCharSpeech = (await speechEl.textContent()) ?? ''
    await p.locator('.hh-pet-actor').first().click()
    await expect(speechEl).not.toHaveText(afterCharSpeech)

    // 3 100vh sections scroll smoothly cleanly
    const sections = p.locator('.hh-section')
    await expect(sections).toHaveCount(3)
    const sec3 = sections.nth(2)
    await sec3.scrollIntoViewIfNeeded()
    await expect(sec3).toBeVisible()

    // External link has exact URL + target="_blank" (and fixture verifies ZERO external requests on load)
    const extLink = p.locator('[data-home-link="goc-nhac-cu"]')
    await expect(extLink).toHaveAttribute(
      'href',
      'https://amnhac.hoangnh.online/khong-gian/goc-nhac-cu?instrument=trung',
    )
    await expect(extLink).toHaveAttribute('target', '_blank')
  })
})

test.describe('V8 Sáng tác Blank-Page Assembly, Tall Notes, Top Play Strip & MusicPet', () => {
  test.use({ viewport: { width: 1366, height: 768 }, initialMode: 'compose', autoAssemble: false })

  test('blank-page piece-by-piece assembly, extra instruments, tall balanced note inset, top play bar & MusicPet', async ({
    app: p,
  }) => {
    // Starts in blank-page assembly mode (!hasStaff)
    await expect(p.locator('.sv-blank-drop')).toBeVisible()
    await expect(p.locator('.score-svg')).toHaveCount(0)
    await expect(p.locator('.tbar-pill')).toHaveCount(0)

    const buildTab = await openToolboxTab(p, 'build')

    // Step-by-step assembly: Khuông nhạc -> Khóa Son -> 2/4 -> Ô nhịp | -> Vạch kết ||
    await buildTab.getByRole('button', { name: /Khuông nhạc/ }).click()
    await expect(p.locator('.score-svg')).toBeVisible()
    await expect(p.locator('.sv-phrase-btn', { hasText: 'Câu 1' })).toBeVisible()
    await expect(p.locator('.sv-bar-num-btn')).toHaveCount(0)
    await expect(p.locator('.sv-footer-add')).toHaveCount(0)

    await buildTab.getByRole('button', { name: 'Khóa Son' }).click()
    await buildTab.getByRole('button', { name: 'Nhịp 2/4' }).click()
    await buildTab.getByRole('button', { name: 'Ô nhịp — thêm 1 ô' }).click()
    await expect(p.locator('[data-bar-zone]')).toHaveCount(5)
    await buildTab.getByRole('button', { name: 'Vạch kết đôi' }).click()

    // Add primary + extra melodic & percussion instruments cleanly from the dedicated Nhạc cụ drawer
    const instTab = await openToolboxTab(p, 'instruments')
    await instTab.getByRole('button', { name: 'Thêm Piano', exact: true }).click()
    await instTab.getByRole('button', { name: 'Thêm Sáo', exact: true }).click()
    await instTab.getByRole('button', { name: 'Thêm Trống', exact: true }).click()
    await expect(p.locator('.extra-melody-lane').first()).toBeVisible()
    await expect(p.locator('.rrow').first()).toBeVisible()

    // Switch active melody back to primary Piano lane and place notes
    await p.locator('[data-track-badge="melody"] .sv-lane-main').first().click()
    await clickStaff(p, 0, 67, 0.2) // Son
    await clickStaff(p, 0, 72, 0.7) // Đô5
    await expect(p.locator('[data-n="0:0"]')).toBeVisible()

    // Tall balanced notes: first notehead clears bar left edge cleanly (>= 18px, zero edge-hugging)
    const bar0Box = await p.locator('[data-bar-zone="0"]').boundingBox()
    const head0Box = await p.locator('[data-n="0:0"] .head').boundingBox()
    expect(bar0Box).not.toBeNull()
    expect(head0Box).not.toBeNull()
    if (bar0Box && head0Box) {
      expect(head0Box.x - bar0Box.x).toBeGreaterThanOrEqual(18)
    }

    // Top sheet Play bar: Phát + compact 2-column Cài đặt popover (Lặp lại, Nhịp máy, Dừng từng câu, Điệu nền)
    await expect(p.locator('.tbar-pill')).toHaveCount(0)
    const pop = await openTunePopover(p)
    await expect(pop.getByRole('button', { name: 'Lặp lại' })).toBeVisible()
    await expect(pop.getByRole('button', { name: 'Nhịp máy' })).toBeVisible()
    await expect(pop.getByRole('radio', { name: 'Vui tươi' })).toBeVisible()
    const phraseBtn = pop.getByRole('button', { name: 'Dừng từng câu' })
    await phraseBtn.click()
    await expect(phraseBtn).toHaveAttribute('aria-pressed', 'true')
    await p.keyboard.press('Escape')

    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')

    // MusicPet companion reacts to click with speech bubble and collapses cleanly
    const petDock = p.locator('[data-music-pet="true"]')
    await expect(petDock).toBeVisible()
    await petDock.locator('.mp-pet-btn').click()
    await expect(petDock.locator('.mp-bubble')).toBeVisible()
    await petDock.locator('.mp-collapse-btn').click()
    await expect(petDock).toHaveAttribute('data-collapsed', 'true')
    await expect(petDock.locator('.mp-pill-btn')).toBeVisible()
    await petDock.locator('.mp-pill-btn').click()
    await expect(petDock).toHaveAttribute('data-collapsed', 'false')
  })
})

test.describe('V8 Dừng từng câu phrase auto-pause', () => {
  test.use({ viewport: { width: 1366, height: 768 }, seed: demoSeed() })

  test('Dừng từng câu pauses cleanly after Câu 1 and offers Câu 2', async ({ app: p }) => {
    await setTempo(p, 180)
    const pop = await openTunePopover(p)
    const phraseBtn = pop.getByRole('button', { name: 'Dừng từng câu' })
    await phraseBtn.click()
    await expect(phraseBtn).toHaveAttribute('aria-pressed', 'true')
    await p.keyboard.press('Escape')
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false', { timeout: 10_000 })
    await expect(playBtn(p)).toContainText('Câu 2')
  })
})

test.describe('V8 Nhạc cụ Rotary Wheel (Vòng xoay nhạc cụ) & Constant Bezel Height', () => {
  test.use({ viewport: { width: 1366, height: 768 }, initialMode: 'home' })

  test('direct 5-instrument picker selects all 5 instruments and bezel height stays constant across 1/2/3 octaves', async ({
    app: p,
  }) => {
    await p.locator('[data-mode-tab="piano"]').click()
    await expect(p.locator('.fp-wheel-card')).toBeVisible()
    await expect(p.locator('.fp-wheel-badge')).toHaveText('Chọn nhạc cụ')

    // Click each of the 5 instruments directly in the picker
    const instruments: { id: string; fullName: string; surface: string }[] = [
      { id: 'xylophone', fullName: 'Mộc Cầm Gỗ', surface: 'xylophone' },
      { id: 'sao', fullName: 'Sáo Trúc Việt', surface: 'sao' },
      { id: 'dan-bau', fullName: 'Đàn Bầu Độc Huyền', surface: 'dan-bau' },
      { id: 'percussion', fullName: 'Bộ Gõ Tiểu Học', surface: 'percussion' },
      { id: 'piano', fullName: 'Đàn Piano Cầu Vồng', surface: 'piano' },
    ]
    for (const inst of instruments) {
      const tab = p.locator(`[data-instrument-tab="${inst.id}"]`)
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await expect(p.locator('.full-piano')).toHaveAttribute('data-active-surface', inst.surface)
      await expect(p.locator('.fp-wheel-showcase-name')).toHaveText(inst.fullName)
    }

    // Keyboard ArrowDown advances cleanly from Piano -> Mộc cầm and back
    await p.locator('[data-instrument-tab="piano"]').focus()
    await p.keyboard.press('ArrowDown')
    await expect(p.locator('.full-piano')).toHaveAttribute('data-active-surface', 'xylophone')
    await p.locator('[data-instrument-tab="piano"]').click()
    await expect(p.locator('.full-piano')).toHaveAttribute('data-active-surface', 'piano')

    // Bezel height stays constant (<= 1px delta) across 1 / 2 / 3 octaves!
    const heights: number[] = []
    for (const z of [1, 2, 3] as const) {
      await p.getByRole('radio', { name: `${z} quãng tám` }).click()
      const barBox = await p.locator('.fp-case-bar').boundingBox()
      expect(barBox).not.toBeNull()
      if (barBox) heights.push(barBox.height)
    }
    const maxH = Math.max(...heights)
    const minH = Math.min(...heights)
    expect(maxH - minH).toBeLessThanOrEqual(1)
  })
})
