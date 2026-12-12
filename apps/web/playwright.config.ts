import { defineConfig } from '@playwright/test'

/**
 * End-to-end tests of the classroom tool: the built single file (dist/index.html) in headless
 * Chromium, served over http by `vite preview` (see tests/e2e/helpers.ts for why not file://).
 * No browser is downloaded: point CHROMIUM_PATH at an installed headless Chromium.
 * The parked platform shells have their own config: playwright.parked.config.ts (`e2e:parked`).
 */
const executablePath =
  process.env.CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell`

export default defineConfig({
  testDir: 'tests/e2e',
  testIgnore: /(proto|platform)\.spec/,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  // The CPU-throttled performance test runs alone, after everything else, so parallel tests cannot
  // create long tasks of their own.
  projects: [
    { name: 'main', grepInvert: /@perf/ },
    { name: 'perf', grep: /@perf/, dependencies: ['main'] },
  ],
  webServer: [
    {
      command: 'bunx vite preview --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173/',
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
  use: {
    viewport: { width: 1280, height: 720 },
    launchOptions: { executablePath },
    actionTimeout: 8_000,
  },
})
