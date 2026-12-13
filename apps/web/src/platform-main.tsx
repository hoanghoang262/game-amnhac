import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { initLibrary } from '@/entities/score'
import { applyArtVars } from '@/shared/assets/art'
import './shared/styles/classroom.css'
import './shared/styles/studio.css'

/**
 * Entry of the platform build (`bun run build:platform` -> dist-platform, served by apps/api at
 * vonhac.hoangnh.online): the same classroom tool as the offline file, as a multi-file build.
 * The parked student / teacher / TV shells have their own entry (`parked-main.tsx`).
 */
applyArtVars()
initLibrary()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
