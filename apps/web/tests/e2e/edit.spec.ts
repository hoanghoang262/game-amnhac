import {
  clickStaff,
  expect,
  expectStored,
  melodyBars,
  notes,
  openToolboxTab,
  staffPoint,
  test,
  toast,
} from './helpers'

test.describe('placing and editing notes', () => {
  test('a fresh start opens a clean 4-bar V8 score (Câu 1), zero ghost lyrics, and Nốt tab has Nốt đen active', async ({
    app: p,
  }) => {
    await expect(p.locator('.tb-title-text')).toHaveText('Bài hát mới')
    await expect(notes(p)).toHaveCount(0)
    await expect(p.locator('.system')).toHaveCount(1)
    await expect(p.locator('[data-bar-zone]')).toHaveCount(4)
    await expect(p.locator('.hint-text')).toHaveCount(0)
    await expect(p.locator('.sv-empty-banner')).toBeVisible()
    // V8: Left wooden jigsaw tray defaults open on desktop; switching to Nốt tab shows Nốt đen active
    const notesFlyout = await openToolboxTab(p, 'notes')
    await expect(notesFlyout.getByRole('radio', { name: /^Nốt đen/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  test('click the staff: pure engraved notehead lands, pitch-colored solfège sits below staff, saved', async ({
    app: p,
  }) => {
    await clickStaff(p, 0, 67) // Son
    await expect(notes(p)).toHaveCount(1)
    await expect(p.locator('.sv-empty-banner')).toHaveCount(0)
    await expect(p.locator('[data-n="0:0"] .head')).toHaveCSS('fill', 'rgb(0, 168, 181)')
    await expect(p.locator('[data-n="0:0"] .solfege-below')).toHaveText('Son')
    // Switch to Móc đơn from the Nốt toolbox tab
    const notesFlyout = await openToolboxTab(p, 'notes')
    await notesFlyout.getByRole('radio', { name: /^Móc đơn/ }).click()
    await clickStaff(p, 0, 60, 0.9) // Đô, appended after the quarter
    await clickStaff(p, 0, 64, 0.9) // Mi
    await expect(notes(p)).toHaveCount(3)
    await expectStored(p, (s) => {
      const b = melodyBars(s)[0] ?? []
      return b.map((n) => `${n.p}/${n.d}`).join(' ') === '67/4 60/2 64/2'
    })
  })

  test('a full bar refuses another note with a word and a wiggle', async ({ app: p }) => {
    await clickStaff(p, 0, 67)
    await clickStaff(p, 0, 67, 0.9)
    await clickStaff(p, 0, 69, 0.9)
    await expect(notes(p)).toHaveCount(2)
    await expect(toast(p)).toHaveText('Ô nhịp đầy rồi')
  })

  test('drag a value from the Nốt tab onto the staff (touch-like pointer drag)', async ({
    app: p,
  }) => {
    const notesFlyout = await openToolboxTab(p, 'notes')
    const chip = await notesFlyout.getByRole('radio', { name: /^Nốt trắng/ }).boundingBox()
    if (!chip) throw new Error('no chip')
    const to = await staffPoint(p, 2, 72, 0.3)
    await p.mouse.move(chip.x + chip.width / 2, chip.y + chip.height / 2)
    await p.mouse.down()
    await p.mouse.move(chip.x + 80, chip.y + 40, { steps: 4 })
    await expect(p.locator('.drag-ghost')).toBeVisible()
    await p.mouse.move(to.x, to.y, { steps: 8 })
    await p.mouse.up()
    await expect(p.locator('.drag-ghost')).toHaveCount(0)
    await expect(p.locator('[data-n="2:0"]')).toBeVisible()
    await expectStored(p, (s) => melodyBars(s)[2]?.[0]?.p === 72 && melodyBars(s)[2]?.[0]?.d === 8)
  })

  test('the note handle: hear, change value, up/down, delete; keys do the same', async ({
    app: p,
  }) => {
    await clickStaff(p, 0, 64)
    await expect(p.locator('.note-handle-bar')).toBeVisible()
    await p.locator('.note-handle').getByRole('button', { name: 'Lên' }).click()
    await expectStored(p, (s) => melodyBars(s)[0]?.[0]?.p === 65)
    await p.keyboard.press('ArrowUp')
    await expectStored(p, (s) => melodyBars(s)[0]?.[0]?.p === 67)
    await p.keyboard.press('ArrowDown')
    await expectStored(p, (s) => melodyBars(s)[0]?.[0]?.p === 65)
    await p.locator('.note-handle').getByRole('button', { name: 'Trường độ' }).click()
    await p
      .locator('.note-handle-values')
      .getByRole('radio', { name: 'Móc đơn', exact: true })
      .click()
    await expectStored(p, (s) => melodyBars(s)[0]?.[0]?.d === 2)
    await p.locator('.note-handle').getByRole('button', { name: 'Xoá' }).click()
    await expect(notes(p)).toHaveCount(0)
    await expect(p.locator('.note-handle-bar')).toHaveCount(0)
  })

  test('teacher keys: digits write Đô..Si after selection, Shift+digit picks value, 0 rest, Delete', async ({
    app: p,
  }) => {
    await p.keyboard.press('Shift+Digit2')
    for (const k of ['1', '2', '3', '4']) await p.keyboard.press(k)
    await p.keyboard.press('Shift+Digit3')
    await p.keyboard.press('0') // rest
    await p.keyboard.press('5')
    await expectStored(p, (s) => {
      const b = melodyBars(s)
      return (
        (b[0] ?? []).map((n) => `${n.p}/${n.d}`).join(' ') === '60/2 62/2 64/2 65/2' &&
        b[1]?.[0]?.p === null &&
        b[1]?.[0]?.d === 4
      )
    })
    await p.keyboard.press('ArrowLeft')
    await p.keyboard.press('Delete')
    await expectStored(p, (s) => (melodyBars(s)[0] ?? []).length === 3)
  })

  test('undo and redo with the top bar and with Ctrl+Z / Ctrl+Y', async ({ app: p }) => {
    const undo = p.getByRole('button', { name: 'Hoàn tác' })
    const redo = p.getByRole('button', { name: 'Làm lại' })
    await expect(undo).toBeDisabled()
    await clickStaff(p, 0, 67)
    await clickStaff(p, 1, 69)
    await expect(notes(p)).toHaveCount(2)
    await undo.click()
    await expect(notes(p)).toHaveCount(1)
    await p.keyboard.press('Control+z')
    await expect(notes(p)).toHaveCount(0)
    await expect(undo).toBeDisabled()
    await redo.click()
    await expect(notes(p)).toHaveCount(1)
    await p.keyboard.press('Control+y')
    await expect(notes(p)).toHaveCount(2)
    await p.keyboard.press('Control+Shift+Z')
    await expect(redo).toBeDisabled()
  })

  test('drag a selected note up or down changes its pitch', async ({ app: p }) => {
    await clickStaff(p, 0, 64)
    const from = await staffPoint(p, 0, 64, 0.06)
    const head = await p.locator('[data-n="0:0"] .head').boundingBox()
    if (!head) throw new Error('no head')
    const x = head.x + head.width / 2
    const to = await staffPoint(p, 0, 71)
    await p.mouse.move(x, from.y)
    await p.mouse.down()
    await p.mouse.move(x, (from.y + to.y) / 2, { steps: 3 })
    await p.mouse.move(x, to.y, { steps: 3 })
    await p.mouse.up()
    await expectStored(p, (s) => melodyBars(s)[0]?.[0]?.p === 71)
  })
})
