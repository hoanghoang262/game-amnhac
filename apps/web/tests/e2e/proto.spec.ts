import { expect, type Page, test } from '@playwright/test'

/** Smoke + behaviour tests of the clickable prototype (proto.html, Vite dev server). Mock data, no backend. */
const PROTO = '/proto.html'

function watch(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`)
  })
  return problems
}

const TEACHER: [route: string, heading: string][] = [
  ['gv', 'Chào cô Thúy'],
  ['gv/lop', 'Lớp học'],
  ['gv/lop/2A3', 'Lớp 2A3'],
  ['gv/bai-tap', 'Bài tập'],
  ['gv/bai-tap/moi', 'Tạo bài tập'],
  ['gv/bai-tap/bt2', 'Bước chân nhỏ'],
  ['gv/bai-tap/bt1', 'Chuỗi hạt cầu vồng'],
  ['gv/tiet-hoc', 'Tiết học'],
  ['gv/tiet-hoc/l1', 'Ba nốt đầu tiên: Đô Rê Mi'],
  ['gv/tiet-hoc/l1/truc-tiep', 'Đang chiếu: lớp 2A3'],
  ['gv/bai-hat', 'Kho bài hát'],
  ['gv/bai-hat/s3', 'Bầu trời xanh'],
  ['gv/hoc-lieu', 'Học liệu'],
  ['gv/cai-dat', 'Cài đặt'],
]

test.describe('teacher shell', () => {
  test.use({ viewport: { width: 1280, height: 720 } })
  for (const [route, heading] of TEACHER) {
    test(`renders #/${route}`, async ({ page }) => {
      const problems = watch(page)
      await page.goto(`${PROTO}#/${route}`)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)
      expect(problems).toEqual([])
    })
  }

  test('paste names dialog adds students with distinct looks', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${PROTO}#/gv/lop/2A3`)
    await page.getByRole('button', { name: 'Dán danh sách tên' }).click()
    await expect(page.getByRole('dialog', { name: 'Dán danh sách tên' })).toBeVisible()
    await page.getByRole('button', { name: /^Thêm \d+ học sinh$/ }).click()
    await expect(page.getByText('Đã thêm 5 học sinh')).toBeVisible()
    const looks = await page
      .locator('.sh-table .sh-avatar')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.look))
    expect(looks.length).toBe(34)
    expect(new Set(looks).size).toBe(34)
    expect(problems).toEqual([])
  })

  test('dates follow the 2026 calendar and counts agree', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap`)
    // 14/12/2026 is a Monday.
    await expect(page.getByRole('row', { name: /Bước chân nhỏ/ })).toContainText('Thứ Hai 14/12')
    await page.goto(`${PROTO}#/gv`)
    await expect(page.getByText('Thứ Sáu 11/12/2026')).toBeVisible()
    const chip = await page
      .locator('#ov-grade + span, .sh-chip')
      .filter({ hasText: /bài$/ })
      .first()
      .textContent()
    const badge = await page.locator('.sh-nav-badge').first().textContent()
    expect(badge).toContain((chip ?? '').replace(/\D/g, ''))
  })

  test('create assignment: level follows class grade and warns when changed', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap/moi`)
    await expect(page.getByText('Lớp 2', { exact: true }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Đổi' }).click()
    await page.getByRole('button', { name: 'Lớp 3', exact: true }).click()
    await expect(page.getByRole('alert').filter({ hasText: 'quá khó' })).toBeVisible()
    // "Chép lại câu nhạc" needs a phrase.
    await page.getByRole('button', { name: /Sáng tác tự do/ }).click()
    await page.getByRole('radio', { name: /Để trống/ }).click()
    await page.getByRole('button', { name: /Chép lại câu nhạc/ }).click()
    await expect(page.getByRole('radio', { name: /Một câu nhạc/ })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  test('list screens can show loading, empty, error and offline', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/lop`)
    await page.getByRole('button', { name: 'Bản mẫu' }).click()
    const pick = page.getByLabel('Giả lập trạng thái màn hình')
    await pick.selectOption('loading')
    await expect(page.getByRole('status', { name: 'Đang tải' })).toBeVisible()
    await pick.selectOption('empty')
    await expect(page.getByText('Chưa có lớp nào')).toBeVisible()
    await pick.selectOption('error')
    await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible()
    await pick.selectOption('offline')
    await expect(page.getByText(/Đang mất mạng/)).toBeVisible()
    await expect(page.getByText('Lớp 1 ·').first()).toBeVisible()
  })
})

test.describe('grading inbox', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('opens on first ungraded paper; suggestion is never applied silently; keys work', async ({
    page,
  }) => {
    const problems = watch(page)
    await page.goto(`${PROTO}#/gv/bai-tap/bt2`)
    await expect(page.getByRole('tab', { name: /Chờ chấm/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    // First row of the "waiting" tab is the open paper.
    const firstRow = page.locator('.sh-table tbody tr').first()
    await expect(firstRow).toHaveAttribute('aria-current', 'true')
    const name = ((await firstRow.locator('b').textContent()) ?? '').trim()
    await expect(page.getByRole('region', { name: `Bài của ${name}` })).toBeVisible()
    // Suggestion is only a label; no star is selected.
    await expect(page.getByText(/^Gợi ý: \d sao\./)).toBeVisible()
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(page.getByRole('tab', { name: /Chờ chấm/ })).toContainText('12')

    // Keys: 2 sets two stars; clicking the selected star keeps it; explicit clear removes it.
    await page.keyboard.press('2')
    await expect(page.getByRole('radio', { name: '2 sao' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('radio', { name: '2 sao' }).click()
    await expect(page.getByRole('radio', { name: '2 sao' })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('button', { name: 'Bỏ sao' }).click()
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
    // Enter without stars does not save.
    await page.keyboard.press('Enter')
    await expect(page.getByText('Chọn số sao trước khi lưu')).toBeVisible()
    await expect(page.getByRole('tab', { name: /Chờ chấm/ })).toContainText('12')

    // A accepts the suggestion, Enter saves and moves on.
    await page.keyboard.press('a')
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(1)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('tab', { name: /Chờ chấm/ })).toContainText('11')
    await expect(page.getByRole('tab', { name: /Đã chấm/ })).toContainText('13')
    await expect(page.locator('.sh-table tbody tr').first().locator('b')).not.toHaveText(name)
    // The next paper starts empty again.
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)

    // Comments are per student: type here, it must not appear on the next paper.
    await page.getByLabel('Nhận xét').fill('Rất tốt!')
    await page.keyboard.press('Tab') // leave the textarea; nothing saved yet
    await page.locator('.sh-table tbody tr').nth(1).click()
    await expect(page.getByLabel('Nhận xét')).toHaveValue('')
    expect(problems).toEqual([])
  })

  test('ends with "Xong cả lớp!"', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap/bt2`)
    await expect(page.getByText(/^Gợi ý: \d sao\./)).toBeVisible()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('a')
      await page.keyboard.press('Enter')
      await expect(page.getByRole('tab', { name: /Chờ chấm/ })).toContainText(String(11 - i))
    }
    await expect(page.getByRole('heading', { name: 'Xong cả lớp!' })).toBeVisible()
    await expect(page.getByRole('tab', { name: /Đã chấm/ })).toContainText('24')
  })

  test('bead assignment shows beads, not a staff', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap/bt1`)
    await expect(page.getByText('Chuỗi đủ 8 ô hạt')).toBeVisible()
    await expect(page.locator('.ro-staff .composition, .ro-staff [data-staff]')).toHaveCount(0)
  })

  test('tabs use a roving tab stop', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap/bt2`)
    const tabs = page.getByRole('tab')
    await tabs.first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(tabs.nth(1)).toBeFocused()
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
    await expect(tabs.first()).toHaveAttribute('tabindex', '-1')
  })
})

test.describe('student shell', () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test('every child in a class has a distinct animal + colour', async ({ page }) => {
    await page.goto(`${PROTO}#/hs/ten/2A3`)
    await expect(page.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
    const looks = await page
      .locator('.s-name .sh-avatar')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.look))
    expect(looks.length).toBeGreaterThanOrEqual(29)
    expect(new Set(looks).size).toBe(looks.length)
  })

  test('join: friendly errors, back paths, picture code, change child', async ({ page }) => {
    const problems = watch(page)
    await page.goto(`${PROTO}#/hs`)
    // Empty, malformed and unknown class codes each give a picture + short message.
    await page.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(page.getByRole('alert')).toContainText('Em gõ mã lớp')
    await page.getByRole('textbox').fill('AB1')
    await page.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(page.getByRole('alert')).toContainText('3 chữ và 4 số')
    await page.getByRole('textbox').fill('ZZZ-0000')
    await page.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(page.getByRole('alert')).toContainText('Hỏi cô')
    await page.getByRole('textbox').fill('SQV-2058')
    await page.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(page.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()

    // Wrong class: back to join.
    await page.getByRole('link', { name: 'Sai lớp' }).click()
    await expect(page.getByRole('heading', { name: 'Vào lớp nhé!' })).toBeVisible()
    await page.getByRole('textbox').fill('SQV-2058')
    await page.getByRole('button', { name: 'Vào lớp' }).click()

    // Pick a child, then "Không phải em" goes back to the names.
    await page.locator('.s-name').first().click()
    await expect(page.getByRole('group', { name: 'Mã hình của em' })).toBeVisible()
    await page.getByRole('link', { name: 'Không phải em' }).click()
    await expect(page.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
    await page.locator('.s-name').first().click()

    // Wrong code: picture error, then the slots reset.
    const secret = await page
      .locator('.s-proto-hint img')
      .evaluateAll((els) => els.map((e) => (e as HTMLImageElement).alt))
    const other = secret[0] === 'meo' ? 'ca' : 'meo'
    for (let i = 0; i < 4; i++) await page.locator(`[data-animal="${other}"]`).click()
    await expect(page.getByRole('alert')).toContainText('Chưa đúng')
    await expect(page.getByRole('button', { name: /Ô trống 1/ })).toBeVisible()
    // Right code.
    for (const id of secret) await page.locator(`[data-animal="${id}"]`).click()
    await expect(page.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()

    // Shared tablet: "Đổi bạn".
    await page.getByRole('link', { name: 'Đổi bạn' }).click()
    await expect(page.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
    expect(problems).toEqual([])
  })

  test('home: assignments card on top, 2x2 below, targets at least 56px, no red tiles', async ({
    page,
  }) => {
    await page.goto(`${PROTO}#/hs/trang-chinh`)
    await expect(page.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    const hero = await page.getByRole('link', { name: /Bài cô giao/ }).boundingBox()
    const others = []
    for (const t of ['Vở sáng tạo', 'Đàn cầu vồng', 'Bài hát của lớp', 'Bộ sưu tập']) {
      const b = await page.getByRole('link', { name: t }).boundingBox()
      expect(b?.height ?? 0).toBeGreaterThanOrEqual(56)
      others.push(b)
    }
    expect(hero?.width ?? 0).toBeGreaterThan((others[0]?.width ?? 0) * 1.8)
    expect(others[0]?.y).toBeGreaterThan((hero?.y ?? 0) + (hero?.height ?? 0) - 1)
    expect(others[0]?.y).toBeCloseTo(others[1]?.y ?? 0, 0)
    expect(others[2]?.y).toBeGreaterThan(others[0]?.y ?? 0)
    // Everything fits on the tablet without scrolling.
    const scrolls = await page.evaluate(() => {
      const c = document.querySelector('.sh-content') as HTMLElement
      return c.scrollHeight - c.clientHeight
    })
    expect(scrolls).toBeLessThanOrEqual(0)
    await page.getByRole('link', { name: /Bài cô giao/ }).click()
    await expect(page.getByText('Cô đã xem')).toBeVisible()
  })

  test('portrait home fits without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1180 })
    await page.goto(`${PROTO}#/hs/trang-chinh`)
    await expect(page.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})

test.describe('live lesson: teacher, TV and students', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('live control drives the TV tab over BroadcastChannel; keys; scores; end confirm', async ({
    context,
  }) => {
    const teacher = await context.newPage()
    const tv = await context.newPage()
    const problems = [...watch(teacher), ...watch(tv)]
    await teacher.goto(`${PROTO}#/gv/tiet-hoc/l1/truc-tiep`)
    await tv.goto(`${PROTO}#/tv/K7Q2`)
    await expect(tv.getByTestId('tv-title')).toHaveText('Chào lớp')
    await expect(teacher.getByText('K7Q2').first()).toBeVisible()
    await expect(teacher.getByText('vonhac.hoangnh.online/tv/K7Q2')).toBeVisible()

    await teacher.getByRole('button', { name: /Bước tiếp/ }).click()
    await expect(tv.getByTestId('tv-title')).toHaveText('Đàn lớn: Đô Rê Mi')
    await expect(tv.locator('.piano')).toBeVisible()

    // Clicker keys.
    await teacher.locator('body').click({ position: { x: 700, y: 700 } })
    await teacher.keyboard.press('ArrowRight')
    await expect(tv.getByTestId('tv-title')).toHaveText('Thử thách nghe đoán')
    await teacher.keyboard.press('PageDown')
    await expect(tv.getByTestId('tv-title')).toHaveText('Chiếu bài hay của bạn')
    await teacher.keyboard.press('PageUp')
    await expect(tv.getByTestId('tv-title')).toHaveText('Thử thách nghe đoán')
    await teacher.keyboard.press('ArrowLeft')
    await expect(tv.getByTestId('tv-title')).toHaveText('Đàn lớn: Đô Rê Mi')

    // Team scores are visible without scrolling and can be undone.
    const last = await teacher
      .getByRole('button', { name: 'Cộng 1 điểm cho đội Sắc Màu' })
      .boundingBox()
    expect((last?.y ?? 999) + (last?.height ?? 0)).toBeLessThanOrEqual(720)
    await teacher.getByRole('button', { name: '5. Bảng thi đua đội' }).click()
    await expect(tv.getByTestId('tv-title')).toHaveText('Bảng thi đua đội')
    await teacher.getByRole('button', { name: 'Cộng 1 điểm cho đội Trống Hội' }).click()
    await expect(tv.locator('.tv-bar b').first()).toHaveText('13')
    await teacher.getByRole('button', { name: 'Trừ 1 điểm đội Trống Hội' }).click()
    await expect(tv.locator('.tv-bar b').first()).toHaveText('12')

    await teacher.getByRole('button', { name: 'Khoá máy HS' }).click()
    await expect(tv.getByText('Máy học sinh đang khoá')).toBeVisible()

    // Ending the lesson asks first.
    await teacher.getByRole('button', { name: 'Kết thúc tiết' }).click()
    await expect(teacher.getByRole('dialog', { name: 'Kết thúc tiết học?' })).toBeVisible()
    await teacher.getByRole('button', { name: 'Tiếp tục dạy' }).click()
    await expect(teacher.getByRole('heading', { name: 'Đang chiếu: lớp 2A3' })).toBeVisible()
    await teacher.getByRole('button', { name: 'Kết thúc tiết' }).click()
    await teacher.getByRole('dialog').getByRole('button', { name: 'Kết thúc tiết' }).click()
    await expect(teacher.getByRole('heading', { level: 1, name: 'Tiết học' })).toBeVisible()
    expect(problems).toEqual([])
  })

  test('TV team bars are proportional from a zero baseline; light theme by default', async ({
    page,
  }) => {
    await page.goto(`${PROTO}#/tv`)
    await page.evaluate(() =>
      localStorage.setItem(
        'vonhac-proto-live:state',
        JSON.stringify({ stepIndex: 4, scores: [20, 10, 5, 0] }),
      ),
    )
    await page.reload()
    await expect(page.getByTestId('tv-title')).toHaveText('Bảng thi đua đội')
    await expect(page.getByTestId('tv-stage')).toHaveAttribute('data-tv-theme', 'light')
    const fills = await page.getByTestId('tv-bar-fill').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        const t = (e.parentElement as HTMLElement).getBoundingClientRect()
        return { h: r.height, bottom: r.bottom, trackBottom: t.bottom, trackH: t.height }
      }),
    )
    expect(fills).toHaveLength(4)
    const [a, b, c, d] = fills
    if (!a || !b || !c || !d) throw new Error('bars')
    expect(Math.abs(a.bottom - a.trackBottom)).toBeLessThan(6) // 4px baseline rule
    expect(Math.abs(c.bottom - a.bottom)).toBeLessThan(1.5)
    expect(a.h / a.trackH).toBeGreaterThan(0.97)
    expect(b.h / a.h).toBeCloseTo(0.5, 1)
    expect(c.h / a.h).toBeCloseTo(0.25, 1)
    expect(d.h).toBeLessThan(2)
    // The projected screen has no theme switch; the teacher panel sets it.
    await expect(page.getByRole('button', { name: 'Phòng tối' })).toHaveCount(0)
  })

  test('student tab shows the live banner; lock covers the whole student app', async ({
    context,
  }) => {
    const teacher = await context.newPage()
    const student = await context.newPage()
    await student.setViewportSize({ width: 1024, height: 768 })
    await teacher.goto(`${PROTO}#/gv/tiet-hoc/l1/truc-tiep`)
    await student.goto(`${PROTO}#/hs/bai-co-giao`)
    await expect(student.getByRole('link', { name: 'Cô đang gọi!' })).toBeVisible()
    await teacher.getByRole('button', { name: 'Khoá máy HS' }).click()
    await expect(student.getByRole('alertdialog', { name: 'Cả lớp nhìn lên bảng' })).toBeVisible()
    // Still locked after navigating inside the student app.
    await student.goto(`${PROTO}#/hs/bo-suu-tap`)
    await expect(student.getByRole('alertdialog')).toBeVisible()
    await teacher.getByRole('button', { name: /Đang khoá/ }).click()
    await expect(student.getByRole('alertdialog')).toHaveCount(0)
  })
})

test.describe('shared components', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('data table rows are one tab stop with arrow navigation and no aria-selected', async ({
    page,
  }) => {
    await page.goto(`${PROTO}#/gv/bai-tap`)
    const rows = page.locator('.sh-table tbody tr')
    await expect(rows.first()).toHaveAttribute('tabindex', '0')
    await expect(rows.nth(1)).toHaveAttribute('tabindex', '-1')
    await expect(page.locator('.sh-table [aria-selected]')).toHaveCount(0)
    await rows.first().focus()
    await page.keyboard.press('ArrowDown')
    await expect(rows.nth(1)).toBeFocused()
    await page
      .getByRole('button', { name: /Bài tập/ })
      .first()
      .click()
    await expect(page.locator('.sh-table th[aria-sort="ascending"]')).toHaveCount(1)
  })

  test('drawer traps focus, closes on Escape and returns focus', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/lop/2A3`)
    const opener = page.getByRole('button', { name: 'In thẻ QR' })
    await opener.click()
    const drawer = page.getByRole('dialog', { name: 'Thẻ QR lớp 2A3' })
    await expect(drawer).toBeVisible()
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
    expect(await drawer.evaluate((d) => d.contains(document.activeElement))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(drawer).toHaveCount(0)
    await expect(opener).toBeFocused()
  })
})

test.describe('review follow-ups', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('inbox: subtitle follows counts, Enter saves from a star, "Chiếu lên TV" sets the TV paper', async ({
    context,
  }) => {
    const teacher = await context.newPage()
    const tv = await context.newPage()
    await tv.goto(`${PROTO}#/tv`)
    await teacher.goto(`${PROTO}#/gv/bai-tap/bt2`)
    await expect(teacher.getByText(/24\/29 bài đã nộp · 12 chờ chấm/)).toBeVisible()
    const name = (
      (await teacher.locator('.sh-table tbody tr').first().locator('b').textContent()) ?? ''
    ).trim()
    await teacher.getByRole('button', { name: 'Chiếu lên TV' }).click()
    await expect(tv.getByTestId('tv-title')).toHaveText('Chiếu bài hay của bạn')
    await expect(tv.getByRole('heading', { name })).toBeVisible()
    // Enter while a star has focus saves and moves on.
    await teacher.getByRole('radio', { name: '2 sao' }).click()
    await teacher.keyboard.press('Enter')
    await expect(teacher.getByText(/24\/29 bài đã nộp · 11 chờ chấm/)).toBeVisible()
  })

  test('the teacher panel switches the TV to the dark room; lock title is student-sized', async ({
    context,
  }) => {
    const teacher = await context.newPage()
    const tv = await context.newPage()
    const student = await context.newPage()
    await student.setViewportSize({ width: 1024, height: 768 })
    await teacher.goto(`${PROTO}#/gv/tiet-hoc/l1/truc-tiep`)
    await tv.goto(`${PROTO}#/tv`)
    await student.goto(`${PROTO}#/hs/trang-chinh`)
    await teacher.getByRole('button', { name: 'Phòng tối' }).click()
    await expect(tv.getByTestId('tv-stage')).toHaveAttribute('data-tv-theme', 'dark')
    await teacher.getByRole('button', { name: 'Khoá máy HS' }).click()
    const size = await student
      .getByRole('heading', { name: 'Cả lớp nhìn lên bảng nhé!' })
      .evaluate((h) => Number.parseFloat(getComputedStyle(h).fontSize))
    expect(size).toBeGreaterThanOrEqual(34)
  })

  test('prototype chip is a small collapsed pill at the bottom right', async ({ page }) => {
    await page.goto(`${PROTO}#/gv/bai-tap/bt2`)
    const pill = page.getByRole('button', { name: 'Bản mẫu' })
    const b = await pill.boundingBox()
    expect(b?.width ?? 999).toBeLessThan(120)
    expect((b?.x ?? 0) + (b?.width ?? 0)).toBeGreaterThan(1180)
    expect(b?.y ?? 0).toBeGreaterThan(660)
  })
})
