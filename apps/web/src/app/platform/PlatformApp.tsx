import type { VonhacApi } from '@vonhac/contracts'
import { useEffect, useState } from 'react'
import { App } from '@/app/App'
import { initLibrary } from '@/entities/score'
import { DesignSystem } from '@/pages/design-system'
import { RainbowPiano } from '@/pages/rainbow-piano'
import { StudentShell } from '@/pages/student'
import { TeacherShell } from '@/pages/teacher'
import { TvShell } from '@/pages/tv'
import { ApiProvider } from '@/shared/api'
import { applyArtVars } from '@/shared/assets/art'
import { PROTO_ART } from '@/shared/assets/proto'
import { installLinkInterceptor, matchPath, usePath } from '@/shared/lib/router'
import { ConfirmHost } from '@/shared/ui'
import './platform.css'

/** The classroom tool, opened from the student home. Its library must load before the first render. */
function Notebook() {
  useState(() => {
    applyArtVars()
    initLibrary()
    return null
  })
  return (
    <>
      <App />
      <a className="nb-home" href="/" aria-label="Về trang chính" data-testid="nb-home">
        <img src={PROTO_ART.mascot} alt="" width={40} height={40} />
      </a>
    </>
  )
}

function Routes() {
  const path = usePath()
  const tv = matchPath('/tv/:code', path)
  if (tv?.code) return <TvShell key={tv.code} code={tv.code} />
  if (matchPath('/gv/*', path)) return <TeacherShell />
  if (matchPath('/thiet-ke', path)) return <DesignSystem />
  if (matchPath('/vo', path)) return <Notebook />
  if (matchPath('/dan', path)) return <RainbowPiano />
  return <StudentShell />
}

/** Platform entry: mounts the student (/), teacher (/gv), TV (/tv/:code) shells and /thiet-ke. */
export function PlatformApp({ api }: { api: VonhacApi }) {
  const path = usePath()
  useEffect(() => installLinkInterceptor(), [])
  // The classroom tool brings its own ConfirmHost; everywhere else one is mounted here.
  const notebook = matchPath('/vo', path)
  return (
    <ApiProvider api={api}>
      <Routes />
      {!notebook && <ConfirmHost />}
    </ApiProvider>
  )
}
