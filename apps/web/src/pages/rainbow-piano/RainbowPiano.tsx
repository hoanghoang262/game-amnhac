import { useEffect } from 'react'
import { PROTO_ART } from '@/shared/assets/proto'
import { AppShell, Icon } from '@/shared/ui'
import { Piano } from '@/widgets/piano-dock'
import './rainbow-piano.css'

/** "Đàn cầu vồng": the rainbow piano on its own, big keys, nothing else (free play). */
export function RainbowPiano() {
  useEffect(() => {
    document.title = 'Đàn cầu vồng'
  }, [])
  return (
    <AppShell
      density="student"
      backdrop="scene"
      scenery={
        <div
          className="rp-scenery"
          style={{ backgroundImage: `url(${PROTO_ART.backdropMeadow})` }}
          aria-hidden="true"
        />
      }
      topbar={
        <a className="rp-home" href="/" aria-label="Về trang chính">
          <Icon name="trang-chu" size={36} />
        </a>
      }
    >
      <div className="rp-stage">
        <h1 className="rp-title">Đàn cầu vồng</h1>
        <div className="rp-piano" data-testid="rainbow-piano">
          <Piano labelMode="solfege" coloredKeys />
        </div>
      </div>
    </AppShell>
  )
}
