import { randomBytes } from 'node:crypto'

/** Environment parsing. Production fails fast when a required variable is missing or unsafe. */

export type EnvName = 'development' | 'test' | 'production'

export interface Config {
  env: EnvName
  port: number
  /** SQLite file (WAL). */
  dbPath: string
  /** Built web platform (index.html + assets); null disables static serving. */
  webDir: string | null
  /** Cloudflare Access team domain, e.g. `team.cloudflareaccess.com`. */
  cfTeamDomain: string | null
  /** Cloudflare Access application AUD tag. */
  cfAud: string | null
  /** HMAC key of the student session cookie. */
  sessionSecret: string
  /** Lower-cased emails allowed to act as teachers (Access only authenticates). */
  teacherEmails: string[]
  /** Fixed teacher email for local work. Only ever set when env is `development`. */
  devTeacherEmail: string | null
  /** Addresses of reverse proxies (cloudflared) whose `Cf-Connecting-Ip` is believed. */
  trustedProxies: string[]
  /** Listen address. */
  host: string
  /** Extra allowed Origin for state-changing requests (same-origin by Host is always allowed). */
  origin: string | null
}

export class ConfigError extends Error {}

type Env = Readonly<Record<string, string | undefined>>

const clean = (v: string | undefined): string | null => {
  const t = v?.trim()
  return t ? t : null
}

export function loadConfig(env: Env): Config {
  const name = clean(env.VONHAC_ENV) ?? 'production'
  if (name !== 'development' && name !== 'test' && name !== 'production') {
    throw new ConfigError(`VONHAC_ENV must be development, test or production (got "${name}")`)
  }
  const production = name === 'production'
  const problems: string[] = []

  const cfTeamDomain = clean(env.CF_ACCESS_TEAM_DOMAIN)
  const cfAud = clean(env.CF_ACCESS_AUD)
  const dbPath = clean(env.VONHAC_DB)
  let sessionSecret = clean(env.SESSION_SECRET)
  const devTeacherEmail = clean(env.VONHAC_DEV_TEACHER_EMAIL)
  const trustedProxies = (env.VONHAC_TRUSTED_PROXIES ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean)
  const teacherEmails = (env.VONHAC_TEACHER_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)

  if (production) {
    if (!cfTeamDomain) problems.push('CF_ACCESS_TEAM_DOMAIN is required')
    if (!cfAud) problems.push('CF_ACCESS_AUD is required')
    if (!dbPath) problems.push('VONHAC_DB is required')
    if (!sessionSecret) problems.push('SESSION_SECRET is required')
    if (!teacherEmails.length) problems.push('VONHAC_TEACHER_EMAILS is required')
    if (!trustedProxies.length) problems.push('VONHAC_TRUSTED_PROXIES is required')
    if (devTeacherEmail) problems.push('VONHAC_DEV_TEACHER_EMAIL must not be set in production')
  } else if (devTeacherEmail && name !== 'development') {
    problems.push('VONHAC_DEV_TEACHER_EMAIL is only allowed when VONHAC_ENV=development')
  }
  if (cfTeamDomain && !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(cfTeamDomain)) {
    problems.push('CF_ACCESS_TEAM_DOMAIN must be a bare host name (no scheme, no path)')
  }
  if (sessionSecret && sessionSecret.length < 32)
    problems.push('SESSION_SECRET needs 32+ characters')

  const port = env.PORT === undefined ? 3000 : Number(env.PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT must be 1..65535')

  if (problems.length) throw new ConfigError(`Invalid configuration: ${problems.join('; ')}`)

  // Outside production a missing secret is replaced by a random one (sessions reset on restart).
  sessionSecret ??= randomBytes(32).toString('base64url')

  return {
    env: name,
    port,
    dbPath: dbPath ?? './data/vonhac.sqlite',
    webDir: clean(env.VONHAC_WEB_DIR),
    cfTeamDomain,
    cfAud,
    sessionSecret,
    teacherEmails,
    trustedProxies,
    host: clean(env.VONHAC_HOST) ?? '0.0.0.0',
    devTeacherEmail,
    origin: clean(env.VONHAC_ORIGIN),
  }
}
