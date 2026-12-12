import { defineConfig } from '@playwright/test'

/**
 * PARKED shells (kept, not mounted in production): the clickable prototype (proto.html on the Vite
 * dev server) and the student / teacher / TV platform on the in-memory mock API (parked.html,
 * built with vite.parked.config.ts). Run with `bun run e2e:parked`; not part of `bun run e2e`.
 */
const executablePath =
  process.env.CHROMIUM_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-linux64/chrome-headless-shell`

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  workers: 4,
  reporter: [['list']],
  projects: [
    { name: 'proto', testMatch: /proto\.spec/, use: { baseURL: 'http://127.0.0.1:4174' } },
    { name: 'platform', testMatch: /platform\.spec/, use: { baseURL: 'http://127.0.0.1:4175' } },
  ],
  webServer: [
    {
      command:
        'bunx vite build --config vite.parked.config.ts --mode mock && bunx vite preview --config vite.parked.config.ts --outDir dist-parked-mock --host 127.0.0.1 --port 4175 --strictPort',
      url: 'http://127.0.0.1:4175/',
      reuseExistingServer: false,
      timeout: 90_000,
    },
    {
      command: 'bunx vite --bypass-lock --host 127.0.0.1 --port 4174 --strictPort',
      url: 'http://127.0.0.1:4174/proto.html',
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
  use: {
    viewport: { width: 1366, height: 768 },
    launchOptions: { executablePath },
    actionTimeout: 8_000,
  },
})
