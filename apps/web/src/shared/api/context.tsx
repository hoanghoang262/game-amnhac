import type { VonhacApi } from '@vonhac/contracts'
import { createContext, type ReactNode, useContext } from 'react'

const ApiContext = createContext<VonhacApi | null>(null)

/** Gives the shells the API adapter chosen at start (mock or http). */
export function ApiProvider({ api, children }: { api: VonhacApi; children: ReactNode }) {
  return <ApiContext.Provider value={api}>{children}</ApiContext.Provider>
}

export function useApi(): VonhacApi {
  const api = useContext(ApiContext)
  if (!api) throw new Error('useApi needs an <ApiProvider>')
  return api
}
