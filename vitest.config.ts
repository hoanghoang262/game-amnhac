import { defineConfig } from 'vitest/config'

/** One unit-test run for the whole repo: every workspace is a project with its own config. */
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'contracts', root: 'packages/contracts', include: ['src/**/*.test.ts'] } },
      { test: { name: 'core', root: 'packages/core', include: ['src/**/*.test.ts'] } },
      { test: { name: 'ui-icons', root: 'packages/ui-icons', include: ['src/**/*.test.ts'] } },
      { test: { name: 'api', root: 'apps/api', include: ['src/**/*.test.ts'] } },
      { test: { name: 'guards', root: 'tests', include: ['guards/**/*.test.ts'] } },
      'apps/web',
    ],
  },
})
