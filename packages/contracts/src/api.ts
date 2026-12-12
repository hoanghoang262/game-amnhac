/** DTOs of the HTTP API (apps/api). `/api/doodle` joins them with the doodle node. */

export const HEALTH_PATH = '/api/health'

export interface HealthResponse {
  status: 'ok'
  service: 'vonhac-api'
}
