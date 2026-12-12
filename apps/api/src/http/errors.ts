import { API_ERROR_STATUS, type ApiErrorCode, apiError } from '@vonhac/contracts'
import type { Context } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

/** Domain failure carrying a contract error code; `errorResponse` maps it to status + body. */
export class HttpError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    /** Overrides the contract status of the code (only for 501 not-implemented). */
    readonly status?: number,
  ) {
    super(message)
  }
}

export const notFound = (what: string) => new HttpError('not-found', `${what} not found`)

export function errorResponse(c: Context, e: HttpError): Response {
  const status = (e.status ?? API_ERROR_STATUS[e.code]) as ContentfulStatusCode
  return c.json(apiError(e.code, e.message), status)
}
