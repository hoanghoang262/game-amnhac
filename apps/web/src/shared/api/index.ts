export { ApiProvider, useApi } from './context'
export { errorCode, isNetworkError, teacherMessage } from './errors'
export {
  createHttpApi,
  HttpCallError,
  httpStatus,
  NETWORK_ERROR_MESSAGE,
  SESSION_EXPIRED_EVENT,
} from './http'
// The mock adapter is not exported here: it is imported on demand (`@/shared/api/mock`) so HTTP builds drop it.
export type { MockApi, MockHooks, MockOptions } from './mock'
export { type Query, useQuery } from './useQuery'
