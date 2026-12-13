import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { initLibrary } from '@/entities/score'
import './shared/styles/classroom.css'
import './shared/styles/studio.css'

/** Offline single file (`bun run build` -> dist/index.html): the classroom tool, no network. */
initLibrary()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
