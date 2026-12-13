import {
  clickStaff,
  demoSeed,
  expect,
  expectNoClipping,
  playBtn,
  staffPoint,
  test,
} from './helpers'

function boxesOverlap(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
  pad = 0,
): boolean {
  return (
    a.x < b.x + b.width - pad &&
    a.x + a.width > b.x + pad &&
    a.y < b.y + b.height - pad &&
    a.y + a.height > b.y + pad
  )
}

test.describe('V6 responsive full-height shell, 3-tab push sidebar & zero-clip stability', () => {
  for (const [w, h] of [
    [1920, 960],
    [1366, 660],
    [1280, 640],
    [1024, 768],
  ] as const) {
    test.describe(`${w}x${h}`, () => {
      test.use({ viewport: { width: w, height: h }, seed: demoSeed() })
      test('full-height sidebar touches viewport bottom, never overlaps score, zero overflow', async ({
        app: p,
      }) => {
        await expectNoClipping(p)
        // Full-height sidebar runs 56px -> 100dvh with ZERO bottom cut-off!
        const collapsedSidebar = await p.locator('.tbx-rail-wood').boundingBox()
        expect(collapsedSidebar).not.toBeNull()
        if (collapsedSidebar) {
          expect(Math.abs(collapsedSidebar.y + collapsedSidebar.height - h)).toBeLessThanOrEqual(2)
        }

        // Only 3 sidebar tabs exist (`Ban nhạc`, `Ghép mẫu`, `Lời & Vẽ`) — ZERO `Nốt` or `Bài nhạc` tabs!
        await expect(p.locator('.tbx-rail-btn')).toHaveCount(3)

        // Each of the 3 push sidebar tabs opens cleanly IN-FLOW with ZERO overlap over the notebook
        for (const tab of ['band', 'patterns', 'decor']) {
          await p.locator(`.tbx-rail-btn[data-tbx-tab="${tab}"]`).click()
          await expect(p.locator(`.tbx-flyout[data-flyout="${tab}"]`)).toBeVisible()
          await expectNoClipping(p)
          const sidebar = await p.locator('.tbx-rail-wood').boundingBox()
          const sheet = await p.locator('.notebook-sheet').boundingBox()
          if (sidebar && sheet) {
            expect(Math.abs(sidebar.y + sidebar.height - h)).toBeLessThanOrEqual(2)
            expect(sheet.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width - 1)
          }
          // Sticky sheet header controls NEVER collide even with sidebar expanded!
          const metaBox = await p.locator('.sv-meta-chip').boundingBox()
          const ribbonBox = await p.locator('.sv-note-ribbon').boundingBox()
          if (metaBox && ribbonBox) {
            expect(boxesOverlap(metaBox, ribbonBox, 0)).toBe(false)
          }
        }
        await p.keyboard.press('Escape')
        await expect(p.locator('.tbx-flyout')).toHaveCount(0)
      })
    })
  }

  test.describe('tablet portrait 820x1180 slide-over drawer', () => {
    test.use({ viewport: { width: 820, height: 1180 }, seed: demoSeed() })
    test('score sheet gets 100% width with zero overflow; drawer opens from TopBar toggle', async ({
      app: p,
    }) => {
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      )
      expect(overflow).toBe(false)
      await p.getByRole('button', { name: 'Mở hộp công cụ' }).click()
      await expect(p.locator('.tbx-flyout[data-flyout="band"]')).toBeVisible()
      await p.locator('.tbx-collapse-btn').click()
      await expect(p.locator('.tbx-flyout')).toHaveCount(0)
    })
  })
})

test.describe('V6 1-feature-1-home, always-visible playback capsule & scroll bleed guard', () => {
  test.use({ viewport: { width: 1280, height: 640 }, seed: demoSeed() })

  test('zero duplicate controls, zero bottom piano in Sáng tác, Stop button stays clickable during Play', async ({
    app: p,
  }) => {
    // Zero bottom piano / wooden slab in Sáng tác
    await expect(p.locator('.studio-bottom')).toHaveCount(0)
    await expect(p.locator('.piano-case')).toHaveCount(0)
    await expect(p.getByRole('button', { name: 'Mở đàn' })).toHaveCount(0)

    // Zero duplicate + Thêm nhạc cụ on paper header
    await expect(p.locator('.sv-add-band-btn')).toHaveCount(0)

    // Single Nhịp máy control in the floating playback capsule (NOT in PaperHeader popover!)
    await expect(p.getByRole('button', { name: 'Nhịp máy' })).toHaveCount(1)
    await p.locator('.sv-meta-chip').click()
    await expect(p.locator('.sv-meta-pop')).not.toContainText('Gõ nhịp máy')
    await p.keyboard.press('Escape')

    // Click Phát -> Dừng remains visible, opacity=1, inside viewport, unoccluded, and stops cleanly
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(playBtn(p)).toHaveCSS('opacity', '1')
    const box = await playBtn(p).boundingBox()
    expect(box).not.toBeNull()
    if (box) {
      expect(box.y + box.height).toBeLessThanOrEqual(640)
      const hitStop = await p.evaluate(
        ([x, y]) => {
          const el = document.elementFromPoint(x, y)
          return Boolean(el?.closest('.play-btn'))
        },
        [box.x + box.width / 2, box.y + box.height / 2] as [number, number],
      )
      expect(hitStop).toBe(true)
    }
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
  })

  test('opaque sticky sheet header prevents scroll bleed on scroll to System 2/3', async ({
    app: p,
  }) => {
    const headerBg = await p.locator('.sv-util-bar').evaluate((el) => {
      const s = getComputedStyle(el)
      return s.backgroundColor
    })
    expect(headerBg).not.toBe('rgba(0, 0, 0, 0)')
    expect(headerBg).not.toBe('transparent')

    await p.locator('.notebook-scroll').evaluate((el) => {
      el.scrollTop = 360
    })
    const utilBox = await p.locator('.sv-util-bar').boundingBox()
    const scrollBox = await p.locator('.notebook-scroll').boundingBox()
    expect(utilBox).not.toBeNull()
    expect(scrollBox).not.toBeNull()
    if (utilBox && scrollBox) {
      // Scroll container starts strictly at/below the opaque header bottom rule (contain: paint clips SVG!)
      expect(scrollBox.y).toBeGreaterThanOrEqual(utilBox.y + utilBox.height - 1)
    }
  })
})

test.describe('V6 zero-collision engraving & every-system instrument chips', () => {
  test.use({ viewport: { width: 1280, height: 640 } })

  test('beamed G4–E5 downward stems clear solfège cleanly, bar widths stay steady, AND Chú cừu nhỏ renders pitch-colored solfège', async ({
    app: p,
  }) => {
    // Capture Bar 0 width BEFORE placing notes (equal-baseline bar width stability check!)
    const bar0Before = await p.locator('[data-bar-zone="0"]').boundingBox()

    // Place beamed G4–E5 eighths + low C4 on a fresh score
    await p.locator('.sv-note-ribbon').getByRole('radio', { name: 'Móc đơn' }).click()
    await clickStaff(p, 0, 67, 0.15) // G4
    await clickStaff(p, 0, 76, 0.45) // E5
    await clickStaff(p, 1, 60, 0.2) // C4

    const bar0After = await p.locator('[data-bar-zone="0"]').boundingBox()
    if (bar0Before && bar0After) {
      expect(Math.abs(bar0After.width - bar0Before.width)).toBeLessThanOrEqual(2)
    }

    // Wait for beamed downward stems on bar 0 (if 76 isn't in staffPoint STEP, let's check via direct click above top line)
    await expect(p.locator('[data-n="0:0"] .solfege-below')).toBeVisible()
    const solfColor = await p
      .locator('[data-n="0:0"] .solfege-below')
      .evaluate((el) => getComputedStyle(el).fill)
    expect(solfColor).not.toBe('rgb(43, 34, 28)') // Must be pitch-colored, NOT plain black!

    // Verify solfege top clears every stem/beam bottom in System 1 by >= 3px
    const clearance = await p.evaluate(() => {
      const sys = document.querySelector('.system[data-system="0"]')
      if (!sys) return null
      const solfs = [...sys.querySelectorAll('.solfege-below')].map((el) =>
        el.getBoundingClientRect(),
      )
      const stems = [...sys.querySelectorAll('.note .stem')].map((el) => el.getBoundingClientRect())
      const minSolfTop = Math.min(...solfs.map((r) => r.top))
      const maxStemBottom = Math.max(...stems.map((r) => r.bottom))
      return minSolfTop - maxStemBottom
    })
    expect(clearance).not.toBeNull()
    expect(clearance ?? 0).toBeGreaterThanOrEqual(3)

    // Open Chú cừu nhỏ from Library -> harmonized colored solfège (zero plain-black duplicate .lyric!)
    await p.locator('[data-mode-tab="library"]').click()
    await p.locator('.ex-card[data-example="mary-lamb"]').click()
    await expect(p.locator('.tb-title-text')).toHaveText('Chú cừu nhỏ')
    await expect(p.locator('text.lyric')).toHaveCount(0)
    const lambSolf = p.locator('[data-n="0:0"] .solfege-below')
    await expect(lambSolf).toHaveText('Mi')
    const lambColor = await lambSolf.evaluate((el) => getComputedStyle(el).fill)
    expect(lambColor).not.toBe('rgb(43, 34, 28)')
  })

  test('every-system instrument chips appear on scrolled System 2/3 of multi-instrument score', async ({
    app: p,
  }) => {
    await p.locator('[data-mode-tab="library"]').click()
    await p.locator('.ex-card[data-example="frere-jacques"]').click()
    await expect(p.locator('.tb-title-text')).toHaveText('Kìa chuông reo')
    // Kìa chuông reo has 16 bars = 4 systems, each with 3 tracks (Piano, Sáo, Trống) = 12 lane chips!
    const sysCount = await p.locator('.system').count()
    expect(sysCount).toBeGreaterThanOrEqual(3)
    await expect(p.locator('[data-sys-badge="1"]')).toHaveCount(3)
    await expect(p.locator('[data-sys-badge="2"]')).toHaveCount(3)
    // Zero duplicate SVG rrow-icon inside percussion rows!
    await expect(p.locator('.rrow-icon')).toHaveCount(0)
  })

  test('zero overlap for hover NameTag and smart NoteHandle across System 1 bars', async ({
    app: p,
  }) => {
    // Hover Bar 5 (0-indexed bar 5 = Bar 6) C4 and Bar 3 (Bar 4) D5 -> NameTag never overlaps ghost head
    const pt = await staffPoint(p, 3, 74, 0.85)
    await p.mouse.move(pt.x, pt.y)
    await expect(p.locator('.name-tag')).toBeVisible()
    const tagBox = await p.locator('.name-tag').boundingBox()
    const headBox = await p.locator('.ghost-head').boundingBox()
    const sheetBox = await p.locator('.notebook-sheet').boundingBox()
    expect(tagBox).not.toBeNull()
    expect(headBox).not.toBeNull()
    if (tagBox && headBox && sheetBox) {
      expect(boxesOverlap(tagBox, headBox, 1)).toBe(false)
      expect(tagBox.x + tagBox.width).toBeLessThanOrEqual(sheetBox.x + sheetBox.width + 1)
    }

    // Place notes on System 1 Bars 0, 1, 3 and verify NoteHandle NEVER overlaps notehead or solfège
    for (const bar of [0, 1, 3]) {
      await clickStaff(p, bar, 67, 0.4)
      await expect(p.locator('.note-handle-bar')).toBeVisible()
      const handleBox = await p.locator('.note-handle-bar').boundingBox()
      const noteHeadBox = await p.locator(`[data-n="${bar}:0"] .head`).boundingBox()
      const solfBox = await p.locator(`[data-n="${bar}:0"] .solfege-below`).boundingBox()
      expect(handleBox).not.toBeNull()
      expect(noteHeadBox).not.toBeNull()
      expect(solfBox).not.toBeNull()
      if (handleBox && noteHeadBox && solfBox && sheetBox) {
        expect(boxesOverlap(handleBox, noteHeadBox, 0)).toBe(false)
        expect(boxesOverlap(handleBox, solfBox, 0)).toBe(false)
        expect(handleBox.x).toBeGreaterThanOrEqual(sheetBox.x)
        expect(handleBox.x + handleBox.width).toBeLessThanOrEqual(sheetBox.x + sheetBox.width + 1)
      }
    }
  })
})

test('modes: Nhạc cụ playground, Thư viện gallery, Trình chiếu Stage/TV mode', async ({
  app: p,
}) => {
  await expect(p.locator('[data-mode-tab="piano"]')).toContainText('Nhạc cụ')
  await p.locator('[data-mode-tab="piano"]').click()
  await expect(p.locator('.full-piano')).toBeVisible()

  await p.locator('[data-mode-tab="library"]').click()
  await expect(p.locator('.lv-stage')).toBeVisible()

  await p.locator('[data-mode-tab="compose"]').click()
  await p.getByRole('button', { name: 'Trình chiếu' }).click()
  await expect(p.locator('.stage-overlay')).toBeVisible()
  await p.getByRole('button', { name: 'Phòng tối' }).click()
  await expect(p.locator('.stage-overlay')).toHaveAttribute('data-dark', 'true')
  await p.keyboard.press('Escape')
  await expect(p.locator('.stage-overlay')).toHaveCount(0)
})

test('menu: clean Vietnamese labels, explicit Save button + top toast, dialog Đóng button unoccluded above TransportBar', async ({
  app: p,
}) => {
  await p.setViewportSize({ width: 1280, height: 640 })

  // Explicit Lưu button in TopBar saves immediately and displays top-center toast above sheet (never over TransportBar!)
  await p.locator('.tb-save-btn').click()
  const toastEl = p.locator('.toast')
  await expect(toastEl).toHaveText('Đã lưu bài nhạc!')
  const toastBox = await toastEl.boundingBox()
  const tbarBox = await p.locator('.tbar-pill').boundingBox()
  if (toastBox && tbarBox) {
    expect(toastBox.y + toastBox.height).toBeLessThan(tbarBox.y)
  }

  await p.getByRole('button', { name: 'Menu' }).click()
  const menu = p.locator('.tb-menu')
  await expect(menu).toContainText('Lưu ảnh bài nhạc')
  await expect(menu).toContainText('In giấy A4')
  await expect(menu).toContainText('Lưu bản sao')
  await expect(menu).toContainText('Mở bản sao')
  await expect(menu).not.toContainText('.vonhac.json')

  await p.getByRole('menuitemcheckbox', { name: 'Tương phản cao' }).click()
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
  await p.getByRole('menuitem', { name: 'Hướng dẫn nhanh' }).click()
  const dialog = p.getByRole('dialog', { name: 'Hướng dẫn nhanh' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đô Rê Mi Pha Son La Si')

  // Verify Hướng dẫn nhanh close button ("Đóng") is pinned inside the 640px viewport WITHOUT scrolling and strictly ABOVE TransportBar!
  const closeBtn = dialog.getByRole('button', { name: 'Đóng' })
  const closeBox = await closeBtn.boundingBox()
  expect(closeBox).not.toBeNull()
  if (closeBox) {
    expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(640)
    const hitClose = await p.evaluate(
      ([x, y]) => {
        const el = document.elementFromPoint(x, y)
        return Boolean(el?.closest('[role="dialog"]'))
      },
      [closeBox.x + closeBox.width / 2, closeBox.y + closeBox.height / 2] as [number, number],
    )
    expect(hitClose).toBe(true)
  }

  await closeBtn.click()
  await expect(dialog).toHaveCount(0)
  await p.reload()
  await p.waitForSelector('.score-svg')
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('no flyout or hint animations', async ({ app: p }) => {
    await expect(p.locator('.hint-head')).toHaveCSS('animation-name', 'none')
    await p.locator('.tbx-rail-btn[data-tbx-tab="band"]').click()
    await expect(p.locator('.tbx-flyout')).toHaveCSS('animation-name', 'none')
  })
})

test('every icon-only button has an accessible name', async ({ app: p }) => {
  const unnamed = await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => !(b.getAttribute('aria-label') || b.textContent?.trim()))
      .map((b) => b.outerHTML.slice(0, 80)),
  )
  expect(unnamed).toEqual([])
})
