import { demoSeed, expect, expectNoClipping, test } from './helpers'

test.describe('V5 responsive layout & chrome discipline', () => {
  for (const [w, h] of [
    [1366, 768],
    [1280, 720],
    [1920, 1080],
    [1024, 768],
  ] as const) {
    test.describe(`${w}x${h}`, () => {
      test.use({ viewport: { width: w, height: h }, seed: demoSeed() })
      test('nothing clipped, zero overflow, flush collapsible push sidebar never overlaps score', async ({
        app: p,
      }) => {
        await expectNoClipping(p)
        const stage = await p.locator('.cr-stage').boundingBox()
        expect((stage?.width ?? 0) / w).toBeGreaterThanOrEqual(0.84)
        expect((stage?.height ?? 0) / h).toBeGreaterThanOrEqual(0.75)

        // Each of the 5 push sidebar tabs opens cleanly IN-FLOW with ZERO overlap over the notebook and closes on Escape
        for (const tab of ['notes', 'band', 'patterns', 'decor', 'settings']) {
          await p.locator(`.tbx-rail-btn[data-tbx-tab="${tab}"]`).click()
          await expect(p.locator(`.tbx-flyout[data-flyout="${tab}"]`)).toBeVisible()
          await expectNoClipping(p)
          const sidebar = await p.locator('.tbx-rail-wood').boundingBox()
          const sheet = await p.locator('.notebook-sheet').boundingBox()
          if (sidebar && sheet) {
            expect(sheet.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width - 1)
          }
        }
        await p.keyboard.press('Escape')
        await expect(p.locator('.tbx-flyout')).toHaveCount(0)
      })
    })
  }
})

test('modes: Đàn lớn playground, Thư viện gallery, Trình chiếu Stage/TV mode', async ({
  app: p,
}) => {
  await p.locator('[data-mode-tab="piano"]').click()
  await expect(p.locator('.full-piano')).toBeVisible()
  await expect(p.locator('.fp-inst-card')).toHaveCount(4)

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

test('menu: high contrast, help with shortcuts; Escape closes', async ({ app: p }) => {
  await p.getByRole('button', { name: 'Menu' }).click()
  await p.getByRole('menuitemcheckbox', { name: 'Tương phản cao' }).click()
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
  await p.getByRole('menuitem', { name: 'Hướng dẫn nhanh' }).click()
  const dialog = p.getByRole('dialog', { name: 'Hướng dẫn nhanh' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đô Rê Mi Pha Son La Si')
  await p.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await p.reload()
  await p.waitForSelector('.score-svg')
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
})

test('unified wooden 3D rainbow piano drawer: opens flush, plays & records, closes back to pill', async ({
  app: p,
}) => {
  await p.getByRole('button', { name: 'Mở đàn' }).click()
  // Default 2 octaves (C4..C6 = 15 white + 10 black = 25 keys)
  await expect(p.locator('.pkey')).toHaveCount(25)
  // No double bottom bar!
  await expect(p.locator('.tbar-pill')).toHaveCount(0)

  const key = p.locator('.pkey[data-midi="60"]')
  const b = await key.boundingBox()
  if (!b) throw new Error('no key')
  await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.8)
  await p.mouse.down()
  await expect(key).toHaveAttribute('data-down', 'true')
  await p.mouse.up()
  await expect(key).not.toHaveAttribute('data-down', 'true')

  // Arm REC and tap Đô 4 to record directly onto the staff
  await p.getByRole('button', { name: 'Ghi nốt' }).click()
  await p.mouse.click(b.x + b.width / 2, b.y + b.height * 0.8)
  await expect(p.locator('[data-n="0:0"]')).toBeAttached()

  await p.getByRole('button', { name: 'Thu nhỏ đàn' }).click()
  await expect(p.locator('.pkey')).toHaveCount(0)
  await expect(p.locator('.tbar-pill')).toBeVisible()
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('no flyout or hint animations', async ({ app: p }) => {
    await expect(p.locator('.hint-head')).toHaveCSS('animation-name', 'none')
    await p.locator('.tbx-rail-btn[data-tbx-tab="notes"]').click()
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
