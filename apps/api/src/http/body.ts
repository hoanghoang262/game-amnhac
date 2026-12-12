import type { Parsed } from '@vonhac/contracts'
import type { Context } from 'hono'
import { HttpError } from './errors'

/** Read the JSON body and run a contract parser; any fault is `invalid-request` (400). */
export async function readBody<T>(c: Context, parse: (data: unknown) => Parsed<T>): Promise<T> {
  let data: unknown
  try {
    data = await c.req.json()
  } catch {
    throw new HttpError('invalid-request', 'body must be valid JSON')
  }
  const r = parse(data)
  if (!r.ok) throw new HttpError('invalid-request', r.error)
  return r.value
}
