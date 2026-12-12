import { DOODLE_PATH, ROUTES } from '@vonhac/contracts'
import { Hono } from 'hono'
import type { AppEnv } from '../modules/identity/types'
import { HttpError } from './errors'

/**
 * Routes of modules that are not built yet (assignments P3, songs, doodle). The contract has no
 * "not implemented" code, so they answer 501 with code `internal`.
 */
export function notImplementedRoutes(): Hono<AppEnv> {
  const r = new Hono<AppEnv>()
  const refuse = () => {
    throw new HttpError('internal', 'not implemented yet', 501)
  }
  const G = ROUTES.gv
  const H = ROUTES.hs
  r.on(['GET', 'POST'], [G.assignments], refuse)
  r.on(['GET', 'PATCH', 'DELETE'], [G.assignment], refuse)
  r.get(G.submissions, refuse)
  r.post(G.grade, refuse)
  r.get(G.songs, refuse)
  r.get(H.assignments, refuse)
  r.get(H.assignment, refuse)
  r.put(H.submit, refuse)
  r.post(DOODLE_PATH, refuse)
  return r
}
