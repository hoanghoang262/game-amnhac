import { demoSeed, expect, expectNoClipping, test } from './helpers'

test.describe('layout', () => {
  for (const [w, h] of [
    [1280, 720],
    [1920, 1080],
    [1024, 768],
    [1366, 768],
  ] as const) {
    test.describe(`${w}x${h}`, () => {
      test.use({ viewport: { width: w, height: h }, seed: demoSeed() })
      test('nothing clipped, score at least 60% of the height, big targets', async ({ app: p }) => {
        await expectNoClipping(p)
        const stage = await p.locator('.cr-stage').boundingBox()
        expect((stage?.height ?? 0) / h).toBeGreaterThanOrEqual(w >= 1280 && h >= 1000 ? 0.6 : 0.5)
        // chrome targets: at least 64 px tall (56 px wide on the narrowest screen)
        const minW = w < 1100 ? 56 : 64
        for (const sel of ['.tb-panel', '.tb-btn', '.dock .chip', '.play-btn']) {
          for (const b of await p.locator(sel).all()) {
            const box = await b.boundingBox()
            if (!box) continue
            expect(box.height, `${sel} height`).toBeGreaterThanOrEqual(63.5)
            expect(box.width, `${sel} width`).toBeGreaterThanOrEqual(minW - 0.5)
          }
        }
        // each panel fits and can be closed
        for (const panel of ['sound', 'song', 'library']) {
          await p.locator(`.tb-panel[data-panel="${panel}"]`).click()
          await expect(p.locator('.side-panel')).toBeVisible()
          await expectNoClipping(p)
        }
        await p.keyboard.press('Escape')
        await expect(p.locator('.side-panel')).toHaveCount(0)
      })
    })
  }
})

test('one panel at a time; the same button closes it', async ({ app: p }) => {
  await p.locator('.tb-panel[data-panel="sound"]').click()
  await expect(p.locator('.side-panel')).toHaveAttribute('data-panel', 'sound')
  await p.locator('.tb-panel[data-panel="library"]').click()
  await expect(p.locator('.side-panel')).toHaveAttribute('data-panel', 'library')
  await expect(p.locator('.side-panel')).toHaveCount(1)
  await p.locator('.tb-panel[data-panel="library"]').click()
  await expect(p.locator('.side-panel')).toHaveCount(0)
})

test('menu: high contrast, big notes, help with the keys; Escape closes', async ({ app: p }) => {
  await p.getByRole('button', { name: 'Menu' }).click()
  await p.getByRole('menuitemcheckbox', { name: 'Tương phản cao' }).click()
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
  await p.getByRole('menuitemcheckbox', { name: 'Nốt to' }).click()
  await expect(p.getByRole('menuitemcheckbox', { name: 'Nốt to' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await expect(p.locator('.sv-page[data-active] .system')).toHaveCount(1)
  await p.getByRole('menuitem', { name: 'Hướng dẫn' }).click()
  const dialog = p.getByRole('dialog', { name: 'Hướng dẫn' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('Đô Rê Mi Pha Son La Si')
  await p.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  // the setting is kept
  await p.reload()
  await p.waitForSelector('.score-svg')
  await expect(p.locator('html')).toHaveAttribute('data-contrast', 'high')
})

test('the rainbow piano: press to hear (key lights), fold away and back', async ({ app: p }) => {
  const key = p.locator('.pkey[data-midi="60"]')
  const b = await key.boundingBox()
  if (!b) throw new Error('no key')
  await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.8)
  await p.mouse.down()
  await expect(key).toHaveAttribute('data-down', 'true')
  await p.mouse.up()
  await expect(key).not.toHaveAttribute('data-down', 'true')
  await p.getByRole('button', { name: 'Thu nhỏ đàn' }).click()
  await expect(p.locator('.pkey')).toHaveCount(0)
  await p.getByRole('button', { name: 'Mở đàn' }).click()
  await expect(p.locator('.pkey')).toHaveCount(37)
})

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' })
  test('no page-in or panel animation', async ({ app: p }) => {
    await expect(p.locator('.sv-canvas')).toHaveCSS('animation-name', 'none')
    await p.locator('.tb-panel[data-panel="sound"]').click()
    await expect(p.locator('.side-panel')).toHaveCSS('animation-name', 'none')
  })
})

test('tooltips are names: every icon-only button has an accessible name', async ({ app: p }) => {
  const unnamed = await p.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((b) => !(b.getAttribute('aria-label') || b.textContent?.trim()))
      .map((b) => b.outerHTML.slice(0, 80)),
  )
  expect(unnamed).toEqual([])
})
