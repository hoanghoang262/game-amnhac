/** Screenshots the gallery with the cached headless Chromium. Run: bun scripts/screenshot.ts [prefix] */
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const prefix = process.argv[2] ?? 'p0-icons'
const executablePath =
  process.env.CHROMIUM_PATH ??
  `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell`

const browser = await chromium.launch({ executablePath })
const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 2 })
await page.goto(`file://${root}/docs/frontend/icon-gallery.html`)
const tables = page.locator('table')
for (const [i, g] of ['teacher', 'student', 'status', 'tv', 'instruments'].entries()) {
  await tables.nth(i).screenshot({ path: `${root}/docs/screens/${prefix}-${g}.png` })
}
await browser.close()
console.log('screenshots written')
