/** Which API adapter the platform build talks to; set by `vite.platform.config.ts` (mode `mock` = in-memory). */
declare const __VONHAC_API__: 'mock' | 'http'

interface Window {
  /** Mock-only hooks for demos and e2e (present only with the mock adapter). */
  __vonhacMock?: import('@/shared/api').MockHooks
}
