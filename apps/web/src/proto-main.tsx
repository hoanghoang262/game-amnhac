/** Entry of the clickable prototype (proto.html). Not part of the offline single-file build. */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ProtoApp } from '@/app/proto'
import './shared/styles/app.css'
import './shared/styles/v2.css'
import './shared/styles/shells.css'

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ProtoApp />
    </StrictMode>,
  )
}
