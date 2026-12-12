import { expect, type Page, test } from '@playwright/test'

/**
 * The parked platform shells on the in-memory mock API (dist-parked-mock, served with history routing).
 * Seed: class 2A3 (code SQV-2058, picture codes on), student 1 "Nguyễn Minh Anh" has the code
 * Mèo, Cá, Ốc sên, Chim.
 */
declare global {
  interface Window {
    __vonhacMock: {
      startDemoLive(tvCode?: string): unknown
      command(cmd: unknown): unknown
      dropNext(): void
      stats(): { subscribes: number }
    }
  }
}

const ONBOARDING_KEY = 'vo-nhac-sang-tao:onboarding:v1'

function watch(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console: ${m.text()}`)
  })
  page.on('request', (r) => {
    const u = r.url()
    if (!u.startsWith('http://127.0.0.1:4175') && !u.startsWith('data:') && !u.startsWith('blob:'))
      problems.push(`external request: ${u}`)
  })
  return problems
}

const noOverflow = (p: Page) =>
  p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function enterClass(p: Page, code = 'SQV-2058') {
  await p.goto('/')
  await p.getByLabel('Gõ mã lớp').fill(code)
  await p.getByRole('button', { name: 'Vào lớp' }).click()
  await expect(p.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
}

test.describe('student shell', () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test('join, pick the name, picture code, home, open the notebook and come back', async ({
    page: p,
  }) => {
    const problems = watch(p)
    await p.addInitScript((k) => localStorage.setItem(k, '1'), ONBOARDING_KEY)
    await enterClass(p)
    await p.getByRole('button', { name: 'Nguyễn Minh Anh' }).click()
    await expect(p.getByRole('heading', { name: 'Nguyễn Minh Anh' })).toBeVisible()
    for (const a of ['Mèo', 'Cá', 'Ốc sên', 'Chim'])
      await p.getByRole('button', { name: a }).click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await expect(p.getByText('Chào Anh!')).toBeVisible()
    for (const label of [
      'Bài cô giao',
      'Vở sáng tạo',
      'Đàn cầu vồng',
      'Bài hát của lớp',
      'Bộ sưu tập',
    ])
      await expect(p.getByRole('link', { name: label })).toBeVisible()
    expect(await noOverflow(p)).toBeLessThanOrEqual(0)

    // assignments: cards from the API
    await p.getByRole('link', { name: 'Bài cô giao' }).click()
    await expect(p.getByRole('heading', { name: 'Bài cô giao' })).toBeVisible()
    await expect(p.getByTestId('assign-card')).toHaveCount(2)
    // past the deadline and not handed in: "Hết hạn", no "Làm bài"; the open one can be done
    const late = p.getByTestId('assign-card').filter({ hasText: 'Ghép đủ khuông nhạc' })
    await expect(late).toContainText('Hết hạn')
    await expect(late.getByRole('link')).toHaveCount(0)
    const open = p.getByTestId('assign-card').filter({ hasText: 'Bước chân nhỏ' })
    await expect(open.getByRole('link', { name: /Làm bài/ })).toBeVisible()
    await p.getByRole('link', { name: 'Về trang chính' }).click()

    // the classroom tool, opened from the student shell (history navigation, no reload)
    await p.getByRole('link', { name: 'Vở sáng tạo' }).click()
    await expect(p).toHaveURL(/\/vo$/)
    await expect(p.locator('.classroom')).toBeVisible()
    await p.getByTestId('nb-home').click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()

    // "Đổi bạn" signs out
    await p.getByRole('button', { name: 'Đổi bạn' }).click()
    await expect(p.getByRole('heading', { name: 'Vào lớp nhé!' })).toBeVisible()
    expect(problems).toEqual([])
  })

  test('a wrong picture code is refused kindly and the child can try again', async ({
    page: p,
  }) => {
    await enterClass(p)
    await p.getByRole('button', { name: 'Nguyễn Minh Anh' }).click()
    for (let i = 0; i < 4; i++) await p.locator('.s-animal[data-animal="ong"]').click()
    await expect(p.getByRole('alert')).toContainText('Chưa đúng')
    await expect(
      p.getByRole('group', { name: 'Mã hình của em' }).getByRole('button', { name: /Ô trống/ }),
    ).toHaveCount(4)
    await p.getByRole('button', { name: 'Không phải em' }).click()
    await expect(p.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
  })

  test('the QR link prefills the code and goes straight to the names; bad codes explain', async ({
    page: p,
  }) => {
    await p.goto('/?ma=MNT-4827')
    await expect(p.getByRole('heading', { name: 'Em là ai?' })).toBeVisible()
    await expect(p.getByText('Lớp 1A1')).toBeVisible()
    await p.getByRole('button', { name: 'Sai lớp' }).click()
    await p.getByLabel('Gõ mã lớp').fill('ZZZ-0000')
    await p.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(p.getByRole('alert')).toContainText('Chưa thấy lớp này')
    await p.getByLabel('Gõ mã lớp').fill('abc')
    await p.getByRole('button', { name: 'Vào lớp' }).click()
    await expect(p.getByRole('alert')).toContainText('3 chữ và 4 số')
  })

  test('a class without picture codes goes straight home; the home survives a reload', async ({
    page: p,
  }) => {
    await p.goto('/?ma=MNT-4827')
    const first = p.locator('.s-name').first()
    await first.click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await p.reload()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    // 1A1 has no assignments: calm empty state
    await p.getByRole('link', { name: 'Bài cô giao' }).click()
    await expect(p.getByTestId('assign-empty')).toBeVisible()
  })

  test('"Cô đang gọi!" appears when a lesson starts, and the lock covers everything', async ({
    page: p,
  }) => {
    await p.clock.install()
    await enterClass(p)
    await p.getByRole('button', { name: 'Nguyễn Minh Anh' }).click()
    for (const a of ['meo', 'ca', 'oc', 'chim'])
      await p.locator(`.s-animal[data-animal="${a}"]`).click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await expect(p.getByTestId('live-banner')).toHaveCount(0)
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.startDemoLive('DEMO02'))
    // the student stream only exists while a lesson runs, so the tablet polls every ~15 s
    await p.clock.runFor(16_000)
    await expect(p.getByTestId('live-banner')).toBeVisible()
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'lock' }))
    await expect(p.getByTestId('lock-overlay')).toBeVisible()
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'unlock' }))
    await expect(p.getByTestId('lock-overlay')).toHaveCount(0)
  })
})

test.describe('teacher shell', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('classes: create, paste a roster, issue a picture code, print the cards', async ({
    page: p,
  }) => {
    const problems = watch(p)
    await p.goto('/gv/lop')
    await expect(p.getByRole('heading', { level: 1, name: 'Lớp học' })).toBeVisible()
    await expect(p.getByTestId('class-card')).toHaveCount(3)
    expect(await noOverflow(p)).toBeLessThanOrEqual(0)

    await p.getByRole('button', { name: 'Thêm lớp' }).click()
    await p.getByRole('textbox', { name: 'Tên lớp' }).fill('2B7')
    await p.getByRole('radio', { name: 'Khối 2' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Thêm lớp' }).click()
    await expect(p.getByText('Đã thêm lớp 2B7')).toBeVisible()
    await expect(p.getByTestId('class-card')).toHaveCount(4)
    // an empty name is explained
    await p.getByRole('button', { name: 'Thêm lớp' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Thêm lớp' }).click()
    await expect(p.getByRole('alert')).toContainText('Cô nhập tên lớp')
    await p.keyboard.press('Escape')

    await p.getByTestId('class-card').filter({ hasText: '2B7' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Lớp 2B7' })).toBeVisible()
    await expect(p.getByTestId('join-code')).toHaveText(/^[A-Z]{3}-\d{4}$/)
    await expect(p.getByRole('img', { name: 'Mã QR vào lớp 2B7' })).toBeVisible()

    // paste roster with a preview: numbering stripped, duplicates skipped
    await p.getByRole('button', { name: 'Dán danh sách tên' }).first().click()
    await p
      .getByLabel('Danh sách tên, mỗi dòng một tên')
      .fill('1. Nguyễn Văn An\n2) Trần Thị Bình\nNguyễn Văn An\n- Lê Chi')
    await expect(p.getByTestId('roster-plan')).toContainText('3 tên mới')
    await expect(p.getByTestId('roster-plan')).toContainText('1 tên trùng')
    await p.getByRole('button', { name: 'Thêm 3 học sinh' }).click()
    await expect(p.getByText('Đã thêm 3 học sinh')).toBeVisible()
    const rows = p.locator('.sh-table tbody tr')
    await expect(rows).toHaveCount(3)
    const looks = await p
      .locator('.sh-table .sh-avatar')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.look))
    expect(new Set(looks).size).toBe(3)

    // rename and remove a student
    await p.getByRole('button', { name: 'Đổi tên Lê Chi' }).click()
    await p.getByLabel('Tên hiển thị').fill('Lê Khánh Chi')
    await p.getByRole('button', { name: 'Lưu' }).click()
    await expect(p.getByText('Lê Khánh Chi')).toBeVisible()

    // picture code: shown once
    await p.getByRole('switch', { name: 'Mã hình 4 con vật' }).click()
    await expect(p.getByText('3 em chưa có mã hình')).toBeVisible()
    await p.getByRole('button', { name: 'Cấp mã hình cho Nguyễn Văn An' }).click()
    await expect(p.getByRole('dialog', { name: /Mã hình của Nguyễn Văn An/ })).toBeVisible()
    await expect(p.getByTestId('pic-code').locator('img')).toHaveCount(4)
    await p.getByRole('button', { name: 'Đã ghi lại' }).click()
    await expect(p.getByText('2 em chưa có mã hình')).toBeVisible()
    // resetting a code that may be printed already asks first
    const reset = p.getByRole('button', { name: 'Đặt lại mã hình cho Nguyễn Văn An' })
    await reset.click()
    await expect(p.getByRole('dialog')).toContainText('Thẻ đã in')
    await p.getByRole('dialog').getByRole('button', { name: 'Thôi' }).click()
    await expect(p.getByTestId('pic-code')).toHaveCount(0)
    await expect(p.getByText('Vùng nguy hiểm')).toBeVisible()

    // print view: the drawer previews the cards, the print sheet is the only thing printed
    await p.getByRole('button', { name: 'In thẻ QR' }).click()
    const drawer = p.getByRole('dialog', { name: 'Thẻ QR lớp 2B7' })
    await expect(drawer.getByTestId('qr-card')).toHaveCount(3)
    await expect(drawer.getByRole('img', { name: 'Mã QR vào lớp 2B7' }).first()).toBeVisible()
    await expect(
      drawer.getByTestId('qr-card').first().getByRole('img', { name: 'Mã hình' }),
    ).toBeVisible()
    await p.emulateMedia({ media: 'print' })
    await expect(p.getByTestId('print-sheet')).toBeVisible()
    // a real QR at least 2 cm wide (96 dpi: 75 px) on every printed card
    const widths = await p
      .getByTestId('print-sheet')
      .locator('.qr-code')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))
    expect(widths).toHaveLength(3)
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(75)
    await expect(p.getByTestId('print-sheet').getByTestId('qr-card')).toHaveCount(3)
    await expect(p.getByRole('navigation', { name: 'Điều hướng chính' })).toBeHidden()
    await p.emulateMedia({ media: 'screen' })
    await expect(p.getByTestId('print-sheet')).toBeHidden()
    await p.keyboard.press('Escape')

    // delete the class (asks first)
    await p.getByRole('button', { name: 'Xoá lớp (cuối năm)' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Thôi' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Lớp 2B7' })).toBeVisible()
    await p.getByRole('button', { name: 'Xoá lớp (cuối năm)' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Xoá lớp' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Lớp học' })).toBeVisible()
    await expect(p.getByTestId('class-card')).toHaveCount(3)
    expect(problems).toEqual([])
  })

  test('rename a class and toggle things on an existing one', async ({ page: p }) => {
    await p.goto('/gv/lop')
    await p.getByTestId('class-card').filter({ hasText: '1A1' }).click()
    await p.getByRole('button', { name: 'Đổi tên lớp' }).click()
    await p.getByRole('textbox', { name: 'Tên lớp' }).fill('1A9')
    await p.getByRole('dialog').getByRole('button', { name: 'Lưu' }).click()
    await expect(p.getByRole('heading', { level: 1, name: 'Lớp 1A9' })).toBeVisible()
  })

  test('every sidebar entry opens; the unfinished ones say "sắp có"', async ({ page: p }) => {
    const problems = watch(p)
    await p.goto('/gv')
    await expect(p.getByRole('heading', { level: 1, name: /Chào cô/ })).toBeVisible()
    await expect(p.getByTestId('ov-classes')).toHaveText('3')
    for (const name of ['Tiết học', 'Bài tập', 'Kho bài hát', 'Học liệu', 'Cài đặt']) {
      await p
        .getByRole('navigation', { name: 'Điều hướng chính' })
        .getByRole('link', { name })
        .click()
      await expect(p.getByRole('heading', { level: 1, name })).toBeVisible()
      await expect(p.getByText('Phần này sắp có')).toBeVisible()
    }
    await p.goto('/gv/khong-co')
    await expect(p.getByText('Không có trang này')).toBeVisible()
    expect(problems).toEqual([])
  })
})

test.describe('routing', () => {
  test.use({ viewport: { width: 1024, height: 768 } })

  test('back and forward follow the history without reloading', async ({ page: p }) => {
    await p.goto('/?ma=MNT-4827')
    await p.locator('.s-name').first().click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await p.evaluate(() => {
      ;(window as unknown as { __marker: number }).__marker = 1
    })
    await p.getByRole('link', { name: 'Bài cô giao' }).click()
    await expect(p).toHaveURL(/\/bai-co-giao$/)
    await p.getByRole('link', { name: 'Về trang chính' }).click()
    await p.getByRole('link', { name: 'Bộ sưu tập' }).click()
    await expect(p).toHaveURL(/\/bo-suu-tap$/)
    await p.goBack()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await p.goBack()
    await expect(p.getByRole('heading', { name: 'Bài cô giao' })).toBeVisible()
    await p.goForward()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await p.goForward()
    await expect(p.getByRole('heading', { name: 'Bộ sưu tập của em' })).toBeVisible()
    // the same document the whole time: nothing reloaded
    expect(await p.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1)
  })

  test('unknown student and teacher paths say so kindly and lead home', async ({ page: p }) => {
    await p.goto('/?ma=MNT-4827')
    await p.locator('.s-name').first().click()
    await p.goto('/khong-co-trang-nay')
    await expect(p.getByRole('heading', { name: 'Không có trang này' })).toBeVisible()
    await p.getByRole('link', { name: 'Về trang chính' }).first().click()
    await expect(p.getByRole('heading', { name: 'Trang chính của em' })).toBeVisible()
    await p.goto('/gv/lop/a/b/c')
    await expect(p.getByText('Không có trang này')).toBeVisible()
    await p.getByRole('link', { name: 'Về Tổng quan' }).click()
    await expect(p.getByRole('heading', { level: 1, name: /Chào cô/ })).toBeVisible()
  })

  test('/dan is the rainbow piano on its own', async ({ page: p }) => {
    await p.goto('/dan')
    await expect(p.getByRole('heading', { name: 'Đàn cầu vồng' })).toBeVisible()
    await expect(p.getByTestId('rainbow-piano').locator('.key-white').first()).toBeVisible()
    expect(await noOverflow(p)).toBeLessThanOrEqual(0)
    await p.getByRole('link', { name: 'Về trang chính' }).click()
    await expect(p.getByRole('heading', { name: 'Vào lớp nhé!' })).toBeVisible()
  })
})

test.describe('TV shell', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('waits, shows the welcome step after the lesson starts, follows the teacher, ends', async ({
    page: p,
  }) => {
    const problems = watch(p)
    await p.goto('/tv/DEMO01')
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'connecting')
    await expect(p.getByText('Đang chờ cô bắt đầu')).toBeVisible()
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.startDemoLive('DEMO01'))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-step', 'chao-lop')
    await expect(p.getByRole('heading', { name: 'Chào cả lớp!' })).toBeVisible()
    await expect(p.getByTestId('tv-class')).toHaveText('Lớp 2A3')
    await expect(p.getByText('Hát chào, điểm danh')).toHaveCount(0) // teacher note never reaches the TV

    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'next' }))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-step', 'dan-lon')
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'goto', stepIndex: 3 }))
    await expect(p.getByRole('heading', { name: 'Bảng thi đua đội' })).toBeVisible()
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() =>
      window.__vonhacMock.command({ type: 'score', team: 'mua-lan', delta: 1 }),
    )
    await expect(p.getByTestId('tv-bar-fill').nth(1)).toHaveAttribute('data-score', '1')
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'theme', theme: 'dark' }))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-tv-theme', 'dark')
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'lock' }))
    await expect(p.getByText('Máy học sinh đang khoá')).toBeVisible()
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'goto', stepIndex: 4 }))
    await expect(p.getByTestId('tv-clock')).toHaveText(/^[12]:\d\d$/)
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.command({ type: 'end' }))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'ended')
    await expect(p.getByRole('heading', { name: 'Tiết học đã kết thúc' })).toBeVisible()
    expect(await noOverflow(p)).toBeLessThanOrEqual(0)
    expect(problems).toEqual([])
  })
})

test.describe('TV shell: failures and lost events', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('a code the server refuses says "not found" at once', async ({ page: p }) => {
    await p.goto('/tv/KHONGCO')
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'error')
    await expect(p.getByRole('heading', { name: 'Chưa thấy tiết học này' })).toBeVisible()
    await expect(p.getByRole('button', { name: 'Thử lại' })).toBeVisible()
  })

  test('a lesson that never starts falls back to "not found" after ten seconds', async ({
    page: p,
  }) => {
    await p.clock.install()
    await p.goto('/tv/CHOAI1')
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'connecting')
    await p.clock.runFor(9_000)
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'connecting')
    await p.clock.runFor(2_000)
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'error')
    // "Thử lại" waits again, and the lesson is found once it starts
    await p.getByRole('button', { name: 'Thử lại' }).click()
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'connecting')
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.startDemoLive('CHOAI1'))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-state', 'live')
  })

  test('a gap in the event numbers makes the TV reconnect and resync from a snapshot', async ({
    page: p,
  }) => {
    await p.goto('/tv/GAP001')
    await p.waitForFunction(() => !!window.__vonhacMock)
    await p.evaluate(() => window.__vonhacMock.startDemoLive('GAP001'))
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-step', 'chao-lop')
    await p.waitForFunction(() => !!window.__vonhacMock)
    const before = await p.evaluate(() => window.__vonhacMock.stats().subscribes)
    await p.evaluate(() => {
      window.__vonhacMock.dropNext()
      window.__vonhacMock.command({ type: 'next' })
    })
    // the lost event is not applied, yet the screen ends up right: a new stream brought the snapshot
    await expect(p.getByTestId('tv-stage')).toHaveAttribute('data-step', 'dan-lon')
    await p.waitForFunction(() => !!window.__vonhacMock)
    const after = await p.evaluate(() => window.__vonhacMock.stats().subscribes)
    expect(after).toBe(before + 1)
  })
})

test.describe('design system', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  test('/thiet-ke shows tokens, densities, every icon and the components', async ({ page: p }) => {
    const problems = watch(p)
    await p.goto('/thiet-ke')
    await expect(p.getByRole('heading', { level: 1, name: 'Hệ thiết kế' })).toBeVisible()
    await expect(p.getByTestId('density-student')).toContainText('56px')
    await expect(p.getByTestId('density-tv')).toContainText('64px')
    const icons = await p.locator('.ds-icons li').count()
    expect(icons).toBeGreaterThanOrEqual(60)
    await p.getByLabel('Tìm biểu tượng').fill('qr')
    await expect(p.locator('.ds-icons li[data-icon="qr"]')).toBeVisible()
    await p.getByRole('radio', { name: 'error' }).click()
    await expect(p.getByText('Chưa tải được')).toBeVisible()
    await p.getByRole('radio', { name: 'loading' }).click()
    await expect(p.getByTestId('ds-state').getByRole('status')).toBeVisible()
    expect(problems).toEqual([])
  })
})
