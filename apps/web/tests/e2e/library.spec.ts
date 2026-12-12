import { readFileSync } from 'node:fs'
import {
  clickRow,
  clickStaff,
  DEMO_SONG,
  demoSeed,
  expect,
  expectStored,
  LIB_KEY,
  melodyBars,
  notes,
  OLD_LIB_KEY,
  playBtn,
  stored,
  test,
  toast,
} from './helpers'

const lib = (p: import('@playwright/test').Page) =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), LIB_KEY)

test.describe('library', () => {
  test('autosave survives a reload; the title is edited in the Bài panel', async ({ app: p }) => {
    await clickStaff(p, 0, 67)
    await clickStaff(p, 1, 69)
    await p.locator('.tb-panel[data-panel="song"]').click()
    const title = p.locator('.side-panel').getByRole('textbox', { name: 'Tên bài' })
    await title.fill('Con chim non')
    await title.press('Enter')
    await expect(p.locator('.tb-title-text')).toHaveText('Con chim non')
    await expectStored(p, (s) => s.title === 'Con chim non' && melodyBars(s)[1]?.length === 1)
    await p.reload()
    await p.waitForSelector('.score-svg')
    await expect(p.locator('.tb-title-text')).toHaveText('Con chim non')
    await expect(notes(p)).toHaveCount(2)
  })

  test('new score for a class, open, duplicate, delete with a confirm', async ({ app: p }) => {
    await clickStaff(p, 0, 67)
    await p.locator('.tb-panel[data-panel="library"]').click()
    const panel = p.locator('.side-panel')
    await panel.getByRole('button', { name: 'Bài mới' }).click()
    await panel.locator('.preset-card[data-preset="lop3"]').click()
    await expect(notes(p)).toHaveCount(0)
    // Lớp 3 offers sixteenths and the dot
    await expect(p.getByRole('radio', { name: 'Móc kép' })).toBeVisible()
    await expect(p.getByRole('button', { name: /^Chấm dôi/ })).toBeVisible()
    await expect(panel.locator('.lib-item')).toHaveCount(2)
    // open the first one again
    await panel.locator('.lib-item:has([data-preset="lop1"]) .lib-open').click()
    await expect(notes(p)).toHaveCount(1)
    // duplicate: a copy opens
    await panel
      .locator('.lib-item[data-open="true"]')
      .getByRole('button', { name: 'Sao chép' })
      .click()
    await expect(panel.locator('.lib-item')).toHaveCount(3)
    await expect(p.locator('.tb-title-text')).toHaveText('Bài hát mới (bản sao)')
    await expect(notes(p)).toHaveCount(1)
    // delete asks first; "Thôi" keeps it
    await panel.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Xoá' }).click()
    await p.getByRole('button', { name: 'Thôi' }).click()
    await expect(panel.locator('.lib-item')).toHaveCount(3)
    await panel.locator('.lib-item[data-open="true"]').getByRole('button', { name: 'Xoá' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Xoá' }).click()
    await expect(panel.locator('.lib-item')).toHaveCount(2)
    expect((await lib(p)).items).toHaveLength(2)
    // "Lưu" saves right away
    await panel.getByRole('button', { name: 'Lưu' }).click()
    await expect(toast(p)).toHaveText('Đã lưu')
  })

  test('Bài mẫu: open an example (a copy), it plays, editing it leaves the example alone', async ({
    app: p,
  }) => {
    await p.locator('.tb-panel[data-panel="library"]').click()
    const panel = p.locator('.side-panel')
    await expect(panel.locator('.ex-card')).toHaveCount(9)
    await expect(panel.locator('.ex-card[data-example="ode-to-joy"] .ex-tag')).toHaveText('Lớp 3')
    await panel.locator('.ex-card[data-example="mary-lamb"]').click()
    await expect(p.locator('.tb-title-text')).toHaveText('Chú cừu nhỏ')
    await expect(notes(p).first()).toBeAttached()
    const before = await notes(p).count()
    expect(before).toBeGreaterThan(8)
    // the copy is in the teacher's library
    await expect(panel.locator('.lib-item')).toHaveCount(2)
    // it plays
    await p.locator('.tempo-slider').fill('180')
    await p.locator('.tempo-slider').blur()
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'true')
    await expect(p.locator('.note[data-on]').first()).toBeAttached({ timeout: 3000 })
    await playBtn(p).click()
    await expect(playBtn(p)).toHaveAttribute('data-playing', 'false')
    // edit the copy: delete the first note
    await p.locator('[data-n="0:0"] .head').click({ force: true })
    await p.keyboard.press('Delete')
    await expect(notes(p)).toHaveCount(before - 1)
    // the example is unchanged: opening it again gives a fresh, complete copy
    await panel.locator('.ex-card[data-example="mary-lamb"]').click()
    await expect(notes(p)).toHaveCount(before)
    await expect(panel.locator('.lib-item')).toHaveCount(3)
    await expect(p.locator('.tb-title-text')).toHaveText('Chú cừu nhỏ (2)')
    // credits are in the about dialog
    await p.getByRole('button', { name: 'Menu' }).click()
    await p.getByRole('menuitem', { name: 'Thông tin' }).click()
    await expect(
      p.getByRole('dialog').getByText('Ode an die Freude · L. v. Beethoven (trích)'),
    ).toBeVisible()
  })

  test('a rhythm-only piece hides the empty staff; "+" brings it back; a new piece shows it', async ({
    app: p,
  }) => {
    // a brand-new empty piece shows the staff, the hint and the first lyric line
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await expect(p.locator('.staff-add')).toHaveCount(0)
    await p.locator('.tb-panel[data-panel="library"]').click()
    const panel = p.locator('.side-panel')
    await panel.locator('.ex-card[data-example="tiet-tau-1"]').click()
    await expect(p.locator('[data-row-zone="r1:0"]')).toBeAttached()
    await expect(p.locator('.score-svg .staff-line')).toHaveCount(0)
    await expect(p.locator('.score-svg .hint-text')).toHaveCount(0)
    await expect(p.locator('.score-svg .clef')).toHaveCount(0)
    const rows = await p.locator('[data-row-zone="r1:0"]').boundingBox()
    expect(rows?.y).toBeLessThan(260)
    // the stored piece is untouched by the view rule
    const st = await stored(p)
    expect((st.melody as { bars: unknown[][] }).bars.every((b) => b.length === 0)).toBe(true)
    // "+" shows the staff for editing
    await p.getByRole('button', { name: 'Hiện khuông nhạc' }).click()
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await expect(p.locator('.staff-add')).toHaveCount(0)
    await clickStaff(p, 0, 67)
    await expect(notes(p)).toHaveCount(1)
    // a piece with a melody keeps its staff
    await panel.locator('.ex-card[data-example="mary-lamb"]').click()
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await expect(p.locator('.staff-add')).toHaveCount(0)
  })

  test('editing never hides the staff: rhythm first, or deleting the last melody note', async ({
    app: p,
  }) => {
    // rhythm first on a new score: the staff stays
    await clickRow(p, 'r1', 0)
    await expect(p.locator('[data-h^="r1:0:"]').first()).toBeAttached()
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await expect(p.locator('.staff-add')).toHaveCount(0)
    // one melody note and one hit; delete the note: the staff stays
    await clickStaff(p, 1, 67)
    await expect(notes(p)).toHaveCount(1)
    await p.locator('.note-handle').getByRole('button', { name: 'Xoá' }).click()
    await expect(notes(p)).toHaveCount(0)
    await expect(p.locator('.score-svg .staff-line').first()).toBeAttached()
    await expect(p.locator('.staff-add')).toHaveCount(0)
  })

  test('every example opens and shows its rows', async ({ app: p }) => {
    await p.locator('.tb-panel[data-panel="library"]').click()
    const panel = p.locator('.side-panel')
    const ids = await panel
      .locator('.ex-card')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.example ?? ''))
    expect(ids).toHaveLength(9)
    for (const id of ids) {
      await panel.locator(`.ex-card[data-example="${id}"]`).click()
      await expect(p.locator('.score-svg').first()).toBeVisible()
      await expect(p.locator('[data-row-zone="r1:0"]')).toBeAttached()
    }
  })

  test('export a file and import it back; a bad file is refused kindly', async ({
    app: p,
  }, info) => {
    await clickStaff(p, 0, 72)
    await p.getByRole('button', { name: 'Menu' }).click()
    const dl = p.waitForEvent('download')
    await p.getByRole('menuitem', { name: 'Xuất tệp' }).click()
    const file = await dl
    expect(file.suggestedFilename()).toBe('bai-hat-moi.json')
    const path = info.outputPath('bai.json')
    await file.saveAs(path)
    const data = JSON.parse(readFileSync(path, 'utf8'))
    expect(data.kind).toBe('vo-nhac-sang-tao')
    expect(data.version).toBe(3)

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
    test('a v2 notebook page in localStorage opens as a v3 score (ticks x2)', async ({
      app: p,
    }) => {
      await expect(p.locator('.tb-title-text')).toHaveText('Trang cũ')
      await expect(notes(p)).toHaveCount(3)
      const s = await stored(p)
      expect(s.version).toBe(3)
      expect(s.preset).toBe('lop2')
      expect(melodyBars(s)[0]?.map((n) => n.d)).toEqual([4, 4])
      expect(melodyBars(s)[1]?.[0]?.d).toBe(8)
      // the old library is left untouched
      expect(await p.evaluate((k) => localStorage.getItem(k) !== null, OLD_LIB_KEY)).toBe(true)
      // and the import runs once: a reload does not duplicate it
      await p.reload()
      await p.waitForSelector('.score-svg')
      expect((await lib(p)).items).toHaveLength(1)
    })
  })

  test.describe('with a song', () => {
    test.use({ seed: demoSeed() })
    test('the last open score comes back; the newest is first in the list', async ({ app: p }) => {
      await expect(p.locator('.tb-title-text')).toHaveText('Bài ca buổi sáng')
      await p.locator('.tb-panel[data-panel="library"]').click()
      await expect(p.locator('.lib-title')).toHaveText(['Bài ca buổi sáng', 'Bài thứ hai'])
      expect(JSON.parse(DEMO_SONG).rhythm).toHaveLength(2)
    })
  })
})
