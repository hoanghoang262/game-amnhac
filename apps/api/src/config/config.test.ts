import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from './config'

const prod = {
  VONHAC_ENV: 'production',
  CF_ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
  CF_ACCESS_AUD: 'aud',
  SESSION_SECRET: 's'.repeat(40),
  VONHAC_DB: '/var/lib/vonhac/vonhac.sqlite',
  VONHAC_TEACHER_EMAILS: 'a@x.co',
  VONHAC_TRUSTED_PROXIES: '192.0.2.3',
}

describe('loadConfig', () => {
  it('accepts a complete production environment', () => {
    const c = loadConfig(prod)
    expect(c.env).toBe('production')
    expect(c.port).toBe(3000)
  })
  it('defaults to production and fails fast on missing variables', () => {
    expect(() => loadConfig({})).toThrow(ConfigError)
    for (const k of [
      'CF_ACCESS_TEAM_DOMAIN',
      'CF_ACCESS_AUD',
      'SESSION_SECRET',
      'VONHAC_DB',
      'VONHAC_TEACHER_EMAILS',
      'VONHAC_TRUSTED_PROXIES',
    ]) {
      expect(() => loadConfig({ ...prod, [k]: '' })).toThrow(k)
    }
  })
  it('parses the teacher list: trimmed, lower-cased, empty entries dropped', () => {
    const c = loadConfig({ ...prod, VONHAC_TEACHER_EMAILS: ' A@X.co, ,b@y.co ,' })
    expect(c.teacherEmails).toEqual(['a@x.co', 'b@y.co'])
  })
  it('rejects a short secret and a team domain with a scheme', () => {
    expect(() => loadConfig({ ...prod, SESSION_SECRET: 'short' })).toThrow(/32/)
    expect(() => loadConfig({ ...prod, CF_ACCESS_TEAM_DOMAIN: 'https://x.com' })).toThrow(/host/)
  })
  it('refuses the dev teacher bypass in production and in test', () => {
    expect(() => loadConfig({ ...prod, VONHAC_DEV_TEACHER_EMAIL: 'a@b.co' })).toThrow(/production/)
    expect(() => loadConfig({ VONHAC_ENV: 'test', VONHAC_DEV_TEACHER_EMAIL: 'a@b.co' })).toThrow(
      /development/,
    )
  })
  it('lets development run without Cloudflare settings', () => {
    const c = loadConfig({ VONHAC_ENV: 'development', VONHAC_DEV_TEACHER_EMAIL: 'dev@x.co' })
    expect(c.devTeacherEmail).toBe('dev@x.co')
    expect(c.sessionSecret.length).toBeGreaterThanOrEqual(32)
  })
})
