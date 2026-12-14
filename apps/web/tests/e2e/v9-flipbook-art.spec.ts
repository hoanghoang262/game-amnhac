import { demoSeed, expect, melodyBars, stored, test } from './helpers'

test.describe('V9 3D Creative Flipbook & Euclidean Art Studio', () => {
  test.use({ viewport: { width: 1440, height: 900 }, initialMode: 'compose', seed: demoSeed() })

  test('renders 1200x760 Euclidean Art Studio, 1:1 circle geometry, magic brush, sticker handles, and zero OS emojis', async ({
    app: p,
  }) => {
    // Save DOM reference to ScoreView notebook sheet before flipping (A1 keep-mounted proof)
    await p.evaluate(() => {
      ;(window as unknown as { __musicSheetEl?: Element | null }).__musicSheetEl =
        document.querySelector('.notebook-sheet')
    })

    // Add Art Page via browser-tab '+' menu -> flips to Trang Vẽ 1 and swaps to ArtToolbox
    await p.locator('[data-book-add-menu="true"]').click()
    await p.locator('[data-book-add="true"]').click()
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'true',
    )
    await expect(p.locator('[data-art-toolbox="true"]')).toBeVisible()

    // A1: ScoreView stays mounted while hidden!
    const musicStillMounted = await p.evaluate(() => {
      const el = document.querySelector('.notebook-sheet')
      return (
        el !== null &&
        el === (window as unknown as { __musicSheetEl?: Element | null }).__musicSheetEl
      )
    })
    expect(musicStillMounted).toBe(true)

    // Euclidean 1200x760 viewBox + xMidYMid meet (NEVER none!)
    const svg = p.locator('.art-svg')
    await expect(svg).toBeVisible()
    await expect(svg).toHaveAttribute('viewBox', '0 0 1200 760')
    await expect(svg).toHaveAttribute('preserveAspectRatio', 'xMidYMid meet')

    // Switch backdrop to floral-frame
    await p.locator('[data-art-tab="backdrop"]').click()
    await p.locator('[data-art-backdrop="floral-frame"]').click()
    await expect(svg).toHaveAttribute('data-backdrop', 'floral-frame')

    // Draw a magic brush stroke
    await p.locator('[data-art-tab="brush"]').click()
    await p.locator('[data-art-brush="magic"]').click()
    const box = await svg.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return

    await p.mouse.move(box.x + box.width * 0.18, box.y + box.height * 0.32)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.22, { steps: 8 })
    await p.mouse.move(box.x + box.width * 0.52, box.y + box.height * 0.36, { steps: 8 })
    await p.mouse.up()
    await expect(p.locator('[data-art-stroke]')).toHaveCount(1)

    // Draw a geometric circle -> verify exact 1:1 Euclidean screen width === height (<= 2px)
    await p.locator('[data-art-tab="shape"]').click()
    await p.locator('[data-art-shape-tool="circle"]').click()
    await p.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.22)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width * 0.78, box.y + box.height * 0.42, { steps: 6 })
    await p.mouse.up()

    const circleEl = p.locator('[data-art-shape-kind="circle"]').first()
    await expect(circleEl).toBeVisible()
    const circleBox = await circleEl.boundingBox()
    expect(circleBox).not.toBeNull()
    if (circleBox) {
      expect(circleBox.width).toBeGreaterThan(40)
      expect(Math.abs(circleBox.width - circleBox.height)).toBeLessThanOrEqual(2)
    }

    // Place a watercolour sticker -> verify selection handles + flipX
    await p.locator('[data-art-tab="sticker"]').click()
    await p.locator('[data-art-sticker-pick="butterfly"]').click()
    await expect(p.locator('[data-art-sticker]')).toHaveCount(1)
    await expect(p.locator('[data-art-handle="scale"]')).toBeVisible()
    await expect(p.locator('[data-art-handle="rotate"]')).toBeVisible()
    await expect(p.locator('[data-art-handle="flip"]')).toBeVisible()
    await expect(p.locator('[data-art-handle="delete"]')).toBeVisible()

    await p.locator('[data-art-handle="flip"]').click()
    await expect(p.locator('[data-art-sticker]').first()).toHaveAttribute('data-flip-x', 'true')

    // Compact song preview play pill works on Art page
    const playPill = p.locator('[data-art-play="true"]')
    await expect(playPill).toBeVisible()
    await playPill.click()
    await expect(playPill).toHaveAttribute('data-playing', 'true')
    await playPill.click()
    await expect(playPill).toHaveAttribute('data-playing', 'false')

    // A5: Zero OS emojis in CreativeBook & ArtToolbox DOM text
    const uiText = await p.evaluate(() => {
      const a = document.querySelector('[data-creative-book="true"]')?.textContent ?? ''
      const b = document.querySelector('[data-art-toolbox="true"]')?.textContent ?? ''
      return a + b
    })
    expect(/\p{Emoji_Presentation}|\uFE0F/u.test(uiText)).toBe(false)
  })

  test('M6 RED: Delete, Ctrl+Z, and 1..7 on Art page NEVER clobber selected melody notes on Trang Nhạc', async ({
    app: p,
  }) => {
    // 1. Select the first note on Trang Nhạc by clicking its notehead through the SVG hit overlay
    const firstHead = p.locator('[data-n="0:0"] .head').first()
    await expect(firstHead).toBeVisible()
    const headBox = await firstHead.boundingBox()
    expect(headBox).not.toBeNull()
    if (!headBox) return
    await p.mouse.click(headBox.x + headBox.width / 2, headBox.y + headBox.height / 2)
    await expect(p.locator('.note-handle-bar')).toBeVisible()

    const beforeScore = await stored(p)
    const melodyBefore = JSON.stringify(melodyBars(beforeScore))

    // 2. Flip to Trang Vẽ via browser-tab '+' menu and draw 1 stroke
    await p.locator('[data-book-add-menu="true"]').click()
    await p.locator('[data-book-add="true"]').click()
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'true',
    )
    const svg = p.locator('.art-svg')
    const box = await svg.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return

    await p.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.45)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.55, { steps: 6 })
    await p.mouse.up()
    await expect(p.locator('[data-art-stroke]')).toHaveCount(1)

    // 3. Press Delete, Backspace, 1..7, and Ctrl+Z while on Art page
    await p.keyboard.press('Delete')
    await p.keyboard.press('Backspace')
    await p.keyboard.press('Digit1')
    await p.keyboard.press('Digit3')
    await p.keyboard.press('Digit7')
    await p.keyboard.press('Control+z')

    // Ctrl+Z undid ONLY the single art stroke (no double-undo!)
    await expect(p.locator('[data-art-stroke]')).toHaveCount(0)
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'true',
    )

    // 4. Verify melody.bars in stored score is 100% unchanged!
    await p.waitForTimeout(450)
    const afterScore = await stored(p)
    expect(JSON.stringify(melodyBars(afterScore))).toBe(melodyBefore)
  })

  test('M7 undo reveals changed surface, desktop 2-page spread, curled corner flip, and StageMode spread', async ({
    app: p,
  }) => {
    // Add Trang Vẽ 1 via browser-tab '+' menu and draw a stroke
    await p.locator('[data-book-add-menu="true"]').click()
    await p.locator('[data-book-add="true"]').click()
    const svg = p.locator('.art-svg')
    const box = await svg.boundingBox()
    expect(box).not.toBeNull()
    if (!box) return

    await p.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5)
    await p.mouse.down()
    await p.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.4, { steps: 6 })
    await p.mouse.up()
    await expect(p.locator('[data-art-stroke]')).toHaveCount(1)

    // Flip back to Trang Nhạc using bottom-right curled corner
    await p.locator('[data-book-corner-flip="true"]').click()
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'false',
    )

    // M7: Press Ctrl+Z on Trang Nhạc -> automatically reveals Trang Vẽ 1 where the stroke was undone!
    await p.keyboard.press('Control+z')
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'true',
    )
    await expect(p.locator('[data-art-stroke]')).toHaveCount(0)

    // Desktop 2-Page Spread (Mở đôi 2 mặt)
    await p.locator('[data-book-spread-toggle="true"]').click()
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute('data-spread', 'true')
    await expect(p.locator('.notebook-sheet')).toBeVisible()
    await expect(p.locator('.art-svg')).toBeVisible()

    // StageMode TV Spread
    await p.getByRole('button', { name: 'Trình chiếu' }).click()
    const stageSpreadBtn = p.locator('[data-stage-spread-toggle="true"]')
    await expect(stageSpreadBtn).toBeVisible()
    await stageSpreadBtn.click()
    await expect(p.locator('[data-stage-art-pane="true"]')).toBeVisible()
    await p.keyboard.press('Escape')

    // W2-F1: On a non-empty Art page, Escape closes an open ConfirmHost modal instead of being swallowed
    await p.locator('[data-book-spread-edit="true"]').click()
    await expect(p.locator('[data-creative-book="true"]')).toHaveAttribute(
      'data-art-page-active',
      'true',
    )
    await p.locator('[data-art-tab="sticker"]').click()
    await p.locator('[data-art-sticker-pick="star"]').click()
    await p.locator('[title="Xoá trang vẽ"]').first().click()
    await expect(p.locator('[aria-modal="true"]')).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(p.locator('[aria-modal="true"]')).toHaveCount(0)

    // QA-F1: At 820x1180 tablet viewport, StageMode spread pill stays single-line inside viewport (y >= 0, h <= 48)
    await p.setViewportSize({ width: 820, height: 1180 })
    await p.getByRole('button', { name: 'Trình chiếu' }).click()
    await expect(stageSpreadBtn).toBeVisible()
    const spreadBox = await stageSpreadBtn.boundingBox()
    expect(spreadBox).not.toBeNull()
    if (spreadBox) {
      expect(spreadBox.y).toBeGreaterThanOrEqual(0)
      expect(spreadBox.height).toBeLessThanOrEqual(48)
    }
    await p.keyboard.press('Escape')
  })
})
