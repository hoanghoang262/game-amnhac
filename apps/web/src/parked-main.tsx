/**
 * Entry of the PARKED platform shells (student, teacher, TV; kept, not mounted in production).
 * Built only for `bun run e2e:parked` and `bun run dev:parked` (vite.parked.config.ts).
 */
import type { VonhacApi } from '@vonhac/contracts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PlatformApp } from '@/app/platform'
import { createHttpApi } from '@/shared/api'
import './shared/styles/app.css'
import './shared/styles/v2.css'
import './shared/styles/shells.css'
import './shared/styles/classroom.css'

const KEY = 'vonhac-mock-student'

async function chooseApi(): Promise<VonhacApi> {
  if (__VONHAC_API__ === 'mock') {
    const { createMockApi } = await import('@/shared/api/mock')
    const api = createMockApi({
      // The real API keeps the student in a cookie; the mock keeps it for the tab.
      sessionStore: {
        get: () => sessionStorage.getItem(KEY),
        set: (id) => (id ? sessionStorage.setItem(KEY, id) : sessionStorage.removeItem(KEY)),
      },
    })
    window.__vonhacMock = api.demo
    return api
  }
  return createHttpApi('')
}

void chooseApi().then((api) => {
  const root = document.getElementById('root')
  if (!root) return
  createRoot(root).render(
    <StrictMode>
      <PlatformApp api={api} />
    </StrictMode>,
  )
})
