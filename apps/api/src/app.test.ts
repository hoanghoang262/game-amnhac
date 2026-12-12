import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { makeHarness } from './testing/harness'

describe('GET /api/health', () => {
  it('answers ok with the service name, no sign-in needed', async () => {
    const h = await makeHarness()
    const res = await h.call('GET', '/api/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok', service: 'vonhac-api' })
  })
  it('answers unknown API routes with a contract error', async () => {
    const h = await makeHarness()
    const res = await h.call('GET', '/api/nope')
    expect(res.status).toBe(404)
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('not-found')
  })
})

describe('static web platform', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vonhac-web-'))
  mkdirSync(join(dir, 'assets'))
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>shell</title>')
  writeFileSync(join(dir, 'assets', 'app-abc123.js'), 'console.log(1)')

  it('serves the shell for public SPA routes and caches hashed assets for good', async () => {
    const h = await makeHarness({ VONHAC_WEB_DIR: dir })
    for (const p of ['/', '/tv/ABC234', '/thiet-ke']) {
      const res = await h.call('GET', p)
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('shell')
      expect(res.headers.get('cache-control')).toBe('no-cache')
    }
    const asset = await h.call('GET', '/assets/app-abc123.js')
    expect(asset.headers.get('cache-control')).toContain('immutable')
    expect(asset.headers.get('content-type')).toContain('javascript')
    expect((await h.call('GET', '/assets/missing.js')).status).toBe(404)
  })
  it('does not escape the web directory', async () => {
    const h = await makeHarness({ VONHAC_WEB_DIR: dir })
    const res = await h.call('GET', '/..%2f..%2fetc%2fpasswd.txt')
    expect(res.status).toBe(404)
  })
  it('gates every /gv* page: 403 without a valid Access token, shell with one', async () => {
    const h = await makeHarness({ VONHAC_WEB_DIR: dir })
    for (const p of ['/gv', '/gv/lop', '/gv/anything/deep', '/gvx']) {
      expect((await h.call('GET', p)).status).toBe(403)
    }
    const stranger = await h.call('GET', '/gv/lop', {
      headers: await h.teacher('stranger@example.invalid'),
    })
    expect(stranger.status).toBe(403)
    expect(await stranger.text()).toContain('giáo viên')
    const ok = await h.call('GET', '/gv/lop', { headers: await h.teacher() })
    expect(ok.status).toBe(200)
    expect(await ok.text()).toContain('shell')
  })
})

describe('security headers', () => {
  it('sends a same-origin CSP without unsafe-eval or inline script, on every response', async () => {
    const h = await makeHarness()
    for (const p of ['/api/health', '/api/nope', '/gv']) {
      const csp = (await h.call('GET', p)).headers.get('content-security-policy') as string
      expect(csp).toContain("default-src 'self'")
      expect(csp).toContain("frame-ancestors 'none'")
      expect(csp).toContain("script-src 'self'")
      expect(csp).not.toContain('unsafe-eval')
      expect(csp.match(/script-src[^;]*/)?.[0]).not.toContain('unsafe-inline')
    }
  })
  it('sends HSTS in production only', async () => {
    const prod = await makeHarness({}, { env: 'production' })
    expect((await prod.call('GET', '/api/health')).headers.get('strict-transport-security')).toBe(
      'max-age=31536000',
    )
    const test = await makeHarness()
    expect(
      (await test.call('GET', '/api/health')).headers.get('strict-transport-security'),
    ).toBeNull()
  })
  it('never caches the /gv 403 page', async () => {
    const h = await makeHarness()
    const none = await h.call('GET', '/gv')
    expect(none.status).toBe(403)
    expect(none.headers.get('cache-control')).toBe('no-store')
    const stranger = await h.call('GET', '/gv', {
      headers: await h.teacher('stranger@example.invalid'),
    })
    expect(stranger.headers.get('cache-control')).toBe('no-store')
  })
})
