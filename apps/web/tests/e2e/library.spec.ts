import { readFileSync } from 'node:fs'
import {
  clickStaff,
  DEMO_SONG,
  demoSeed,
  expect,
  expectStored,
  LIB_KEY,
  melodyBars,
  notes,
  OLD_LIB_KEY,
  openCompose,
  playBtn,
  setTempo,
  stored,
  test,
  toast,
} from './helpers'

const lib = (p: import('@playwright/test').Page) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), LIB_KEY)

test.describe('library', () => {
  test('autosave survives a reload; inline title in TopNav updates and persists', async ({
    app: p,
  }) => {
    await clickStaff(p, 0, 67)
    await clickStaff(p, 1, 69)
    await p.locator('.tb-title').click()
    const title = p.getByRole('textbox', { name: 'Tên bài' })
    await title.fill('Con chim non')
    await title.press('Enter')
    await expect(p.locator('.tb-title-text')).toHaveText('Con chim non')
    await expectStored(p, (s) => s.title === 'Con chim non' && melodyBars(s)[1]?.length === 1)
    await p.reload()
    await openCompose(p)
    await expect(p.locator('.tb-title-text')).toHaveText('Con chim non')
    await expect(notes(p)).toHaveCount(2)
  })

  test('new score, open, duplicate, delete with confirm in Thư viện mode', async ({ app: p }) => {
    await clickStaff(p, 0, 67)
    await p.locator('[data-mode-tab="library"]').click()
    await p.getByRole('button', { name: 'Bài mới' }).click()
    await expect(notes(p)).toHaveCount(0)

    await p.locator('[data-mode-tab="library"]').click()
    await expect(p.locator('.lib-item')).toHaveCount(2)
    // inline rename directly on saved card without leaving Thư viện
    await p.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Đổi tên' }).click()
    const renameInput = p.getByRole('textbox', { name: 'Tên bài mới' })
    await renameInput.fill('Khúc nhạc sớm mai')
    await renameInput.press('Enter')
    await expect(p.locator('.lib-item[data-open="true"] .lib-title')).toHaveText(
      'Khúc nhạc sớm mai',
    )

    // duplicate active score
    await p.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Sao chép' }).click()
    await expect(p.locator('.tb-title-text')).toHaveText('Khúc nhạc sớm mai (bản sao)')

    await p.locator('[data-mode-tab="library"]').click()
    await expect(p.locator('.lib-item')).toHaveCount(3)
    // delete asks first; "Thôi" keeps it
    await p.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Xoá' }).click()
    await p.getByRole('button', { name: 'Thôi' }).click()
    await expect(p.locator('.lib-item')).toHaveCount(3)
    await p.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Xoá' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click()
    await expect(p.locator('.lib-item')).toHaveCount(2)
    expect((await lib(p)).items).toHaveLength(2)
  })

  test('Bài mẫu: multi-instrument ensemble opens as a copy, plays, and never mutates original', async ({
    app: p,
  }) => {
    await p.locator('[data-mode-tab="library"]').click()
    await expect(p.locator('.lv-sec-title').first()).toContainText('Bài của bạn')
    await expect(p.locator('.ex-card')).toHaveCount(10)
    await expect(
      p.locator('.ex-card[data-example="mua-lan-le-hoi"] .lv-rhythm-preview'),
    ).toBeVisible()
    await p.locator('.ex-card[data-example="frere-jacques"]').click()
    await expect(p.locator('.tb-title-text')).toHaveText('Kìa chuông reo')
    // Multi-instrument ensemble: Piano + Sáo + Trống
    await expect(p.locator('.extra-melody-lane').first()).toBeAttached()
    await expect(p.locator('[data-row-zone="r1:0"]')).toBeAttached()
    const before = await notes(p).count()
    expect(before).toBeGreaterThan(20)

    // It plays smoothly
    await setTempo(p, 180)
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(p.locator('.note[data-on]').first()).toBeAttached({ timeout: 3000 })
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')

    // Credits are in the about dialog
    await p.getByRole('button', { name: 'Menu' }).click()
    await p.getByRole('menuitem', { name: 'Thông tin' }).click()
    await expect(
      p.getByRole('dialog').getByText('Ode an die Freude · L. v. Beethoven (trích)'),
    ).toBeVisible()
  })

  test('a rhythm-only piece hides the empty staff; "+" brings it back', async ({ app: p }) => {
    await p.locator('[data-mode-tab="library"]').click()
    await p.locator('.ex-card[data-example="tiet-tau-1"]').click()
    await expect(p.locator('[data-row-zone="r1:0"]')).toBeAttached()
    await expect(p.locator('.score-svg .staff-line')).toHaveCount(0)
    await p.getByRole('button', { name: 'Hiện khuông nhạc' }).click()
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await clickStaff(p, 0, 67)
    await expect(notes(p)).toHaveCount(1)
  })

  test('export a v4 file and import it back; a bad file is refused kindly', async ({
    app: p,
  }, info) => {
    await clickStaff(p, 0, 72)
    await p.getByRole('button', { name: 'Menu' }).click()
    const dl = p.waitForEvent('download')
    await p.getByRole('menuitem', { name: 'Lưu bản sao' }).click()
    const file = await dl
    expect(file.suggestedFilename()).toBe('bai-hat-moi.json')
    const path = info.outputPath('bai.json')
    await file.saveAs(path)
    const data = JSON.parse(readFileSync(path, 'utf8'))
    expect(data.kind).toBe('vo-nhac-sang-tao')
    expect(data.version).toBe(6)

    await p.getByTestId('import-file').setInputFiles(path)
    await expect(toast(p)).toHaveText('Đã mở bài từ tệp')
    expect((await lib(p)).items).toHaveLength(2)
    await expect(p.locator('[data-n="0:0"]')).toBeAttached()

    await p.getByTestId('import-file').setInputFiles({
      name: 'x.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"kind":"khac"}'),
    })
    await expect(toast(p)).toHaveText('Đây không phải tệp của Vở nhạc sáng tạo.')
    expect((await lib(p)).items).toHaveLength(2)
  })

  test.describe('old notebook pages', () => {
    test.use({
      seed: {
        [OLD_LIB_KEY]: JSON.stringify({
          version: 1,
          currentId: 'p1',
          pages: [
            {
              id: 'p1',
              title: 'Trang cũ',
              level: 2,
              updatedAt: 1_700_000_000_000,
              data: {
                kind: 'vo-nhac-sang-tao',
                version: 2,
                title: 'Trang cũ',
                level: 2,
                timeSig: '2/4',
                bpm: 100,
                measures: [
                  [
                    { p: 60, d: 2 },
                    { p: 64, d: 2 },
                  ],
                  [{ p: 67, d: 4 }],
                  [],
                  [],
                ],
                build: { clefs: [true], sig: true, end: true },
              },
            },
          ],
        }),
      },
    })
    test('a v2 notebook page in localStorage migrates cleanly to v5 (ticks x2)', async ({
      app: p,
    }) => {
      await expect(p.locator('.tb-title-text')).toHaveText('Trang cũ')
      await expect(notes(p)).toHaveCount(3)
      const s = await stored(p)
      expect(s.version).toBe(6)
      expect(s.preset).toBe('lop2')
      expect(melodyBars(s)[0]?.map((n) => n.d)).toEqual([4, 4])
      expect(melodyBars(s)[1]?.[0]?.d).toBe(8)
      expect(await p.evaluate((k) => localStorage.getItem(k) !== null, OLD_LIB_KEY)).toBe(true)
      await p.reload()
      await openCompose(p)
      expect((await lib(p)).items).toHaveLength(1)
    })
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('the last open score comes back; newest is first in Thư viện', async ({ app: p }) => {
      await expect(p.locator('.tb-title-text')).toHaveText('Bài ca buổi sáng')
      await p.locator('[data-mode-tab="library"]').click()
      await expect(p.locator('.lib-title')).toHaveText(['Bài ca buổi sáng', 'Bài thứ hai'])
      expect(JSON.parse(DEMO_SONG).rhythm).toHaveLength(2)
    })
  })
})
