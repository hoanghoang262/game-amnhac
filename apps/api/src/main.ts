import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createApp } from './app'
import { loadConfig } from './config/config'
import { configureDb, migrate } from './db/migrations'

// The only file that touches Bun: open SQLite, migrate, hand the app over to Bun.serve.
const config = loadConfig(process.env)
mkdirSync(dirname(config.dbPath), { recursive: true })
const db = new Database(config.dbPath, { create: true })
configureDb(db)
const version = migrate(db)

const app = createApp({ config, db })
console.info(
  `vonhac-api ${config.env} on ${config.host}:${config.port} (db schema v${version}, web ${config.webDir ?? 'off'})`,
)

export default {
  port: config.port,
  hostname: config.host,
  // No dev error pages (stack traces) in production.
  development: config.env === 'development',
  // The TCP peer decides whether Cf-Connecting-Ip is believed (VONHAC_TRUSTED_PROXIES).
  fetch: (req: Request, server: { requestIP(r: Request): { address: string } | null }) =>
    app.fetch(req, { peer: server.requestIP(req)?.address }),
  // SSE keeps sockets open between 20 s heartbeats.
  idleTimeout: 60,
}
