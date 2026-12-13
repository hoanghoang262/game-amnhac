import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'
import { FILE_URL } from './helpers'

test('the single file runs straight from file:// with no network at all', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(FILE_URL)
  await page.waitForSelector('[data-home-hub="true"]')
  await page.locator('[data-mode-tab="compose"]').click()
  await page.locator('.jigsaw-assemble-btn').click()
  await page.waitForSelector('.score-svg')
  await page.locator('[data-bar-zone="0"]').first().waitFor({ state: 'attached' })
  await page.locator('[data-mode-tab="piano"]').click()
  await expect(page.locator('.fp-key[data-midi="60"]')).toBeVisible()
  expect(requests.filter((u) => !u.startsWith('file:') && !u.startsWith('data:'))).toEqual([])
  expect(errors).toEqual([])
})

test('the offline build is one self-contained file with no platform or network code', () => {
  const html = readFileSync(resolve(process.cwd(), 'dist/index.html'), 'utf8')
  // everything is inlined: no external script, stylesheet, font or image
  expect(html).not.toMatch(/<script[^>]+src=/)
  expect(html).not.toMatch(/<link[^>]+rel="stylesheet"/)
  expect(html).not.toMatch(/url\((?!["']?data:)["']?(?:https?:)?\/\//)
  // none of the platform shells or their HTTP / live adapters
  for (const marker of [
    'EventSource',
    'fetch(',
    'XMLHttpRequest',
    '/api/',
    'credentials:"include"',
    'Vào lớp nhé',
    'Phiên đăng nhập',
  ]) {
    expect(html.includes(marker), marker).toBe(false)
  }
})
