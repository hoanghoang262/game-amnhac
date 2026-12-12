import type { StudentSession } from '@vonhac/contracts'
import { useCallback, useEffect, useState } from 'react'
import { errorCode, useApi } from '@/shared/api'
import { PROTO_ART } from '@/shared/assets/proto'
import { navigate, useLocation } from '@/shared/lib/router'
import { AppShell, Avatar, Icon, tintOf } from '@/shared/ui'
import { Entry } from './Entry'
import { Assignments, Home, NotFound, Soon } from './Home'
import { useStudentLive } from './live'
import { Mascot } from './parts'
import './student.css'

type Auth = { s: 'loading' } | { s: 'out' } | { s: 'error' } | { s: 'in'; me: StudentSession }

function useOnline(): boolean {
  const [on, setOn] = useState(() => navigator.onLine)
  useEffect(() => {
    const up = () => setOn(true)
    const down = () => setOn(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return on
}

/** Covers the whole student app while the teacher locks the tablets. */
function LockOverlay() {
  return (
    <div
      className="s-lock"
      data-density="student"
      role="alertdialog"
      aria-modal="true"
      aria-label="Cả lớp nhìn lên bảng"
      data-testid="lock-overlay"
    >
      <Mascot size={170} />
      <span className="s-lock-ico">
        <Icon name="khoa" size={120} />
      </span>
      <h1 className="s-title">Cả lớp nhìn lên bảng nhé!</h1>
      <Icon name="chieu-tv" size={96} />
    </div>
  )
}

function LiveScreen({ steps, index }: { steps: number; index: number }) {
  return (
    <div className="s-center s-live">
      <Mascot size={150} />
      <div className="s-lookup">
        <Icon name="chieu-tv" size={96} />
      </div>
      <h1 className="s-title">Cô đang dạy</h1>
      <div className="s-dots" role="img" aria-label={`Bước ${index + 1} trên ${steps}`}>
        {Array.from({ length: steps }, (_, i) => (
          <i key={i.toString()} data-on={i <= index} />
        ))}
      </div>
    </div>
  )
}

/**
 * Student shell (kids 6-9): join the class, pick your name, then a home of big picture tiles.
 * The creative notebook itself is opened from here (routes /vo and /dan are mounted by the app).
 */
export function StudentShell() {
  const api = useApi()
  const { path, search } = useLocation()
  const online = useOnline()
  const [auth, setAuth] = useState<Auth>({ s: 'loading' })
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the check
  useEffect(() => {
    let live = true
    api
      .hsMe()
      .then((me) => live && setAuth({ s: 'in', me }))
      .catch((e: unknown) => {
        if (!live) return
        setAuth(errorCode(e) === 'unauthenticated' ? { s: 'out' } : { s: 'error' })
      })
    return () => {
      live = false
    }
  }, [api, attempt])

  const me = auth.s === 'in' ? auth.me : null
  const live = useStudentLive(me !== null)
  const locked = me !== null && live.locked

  const logout = useCallback(async () => {
    try {
      await api.hsLogout()
    } catch {
      // the cookie may already be gone; leaving is what matters
    }
    setAuth({ s: 'out' })
    navigate('/')
  }, [api])

  useEffect(() => {
    document.title = locked ? 'Nhìn lên bảng' : 'Vở nhạc sáng tạo'
  }, [locked])

  // Screens other than the entry need a signed-in student.
  useEffect(() => {
    if (auth.s === 'out' && path !== '/') navigate('/', { replace: true })
  }, [auth.s, path])

  let body: React.ReactNode
  if (auth.s === 'loading') {
    body = (
      <div className="s-center" role="status" aria-busy="true" aria-label="Đang tải">
        <Mascot size={170} />
      </div>
    )
  } else if (auth.s === 'error') {
    body = (
      <div className="s-center">
        <Mascot say={['canh-bao']} size={150} sad />
        <h1 className="s-title">{online ? 'Chưa vào được' : 'Chưa có mạng'}</h1>
        <button type="button" className="s-go" onClick={() => setAttempt((n) => n + 1)}>
          <Icon name="lam-lai" size={36} tone="on-dark" />
          Thử lại
        </button>
      </div>
    )
  } else if (auth.s === 'out') {
    body = (
      <Entry
        prefill={search.get('ma')}
        onDone={(s) => {
          setAuth({ s: 'in', me: s })
          navigate('/', { replace: true })
        }}
      />
    )
  } else {
    switch (path) {
      case '/bai-co-giao':
        body = <Assignments offline={!online} />
        break
      case '/bai-hat':
        body = <Soon icon="bai-hat" title="Bài hát của lớp" />
        break
      case '/bo-suu-tap':
        body = <Soon icon="bo-suu-tap" title="Bộ sưu tập của em" />
        break
      case '/tiet': {
        const s = live.session
        body = <LiveScreen steps={s?.steps.length ?? 1} index={s?.stepIndex ?? 0} />
        break
      }
      case '/':
        body = <Home me={auth.me} />
        break
      default:
        body = <NotFound />
    }
  }

  const inClass = me !== null
  return (
    <>
      <div style={{ display: 'contents' }} inert={locked || undefined}>
        <AppShell
          density="student"
          backdrop="scene"
          scenery={
            <div
              className="s-scenery"
              style={{ backgroundImage: `url(${PROTO_ART.backdropMeadow})` }}
              aria-hidden="true"
            />
          }
          topbar={
            inClass ? (
              <>
                {path !== '/' && (
                  <a className="s-home" href="/" aria-label="Về trang chính">
                    <Icon name="trang-chu" size={36} />
                  </a>
                )}
                <span className="s-me">
                  <Avatar animal={me.animal} tint={tintOf(me.color)} size={52} />
                  <b>{me.displayName}</b>
                </span>
                <button type="button" className="s-switch" onClick={() => void logout()}>
                  <Icon name="hoc-sinh" size={32} />
                  Đổi bạn
                </button>
                <span style={{ flex: 1 }} />
                {live.active && path !== '/tiet' && (
                  <a className="s-call" href="/tiet" data-testid="live-banner">
                    <Icon name="goi-lop" size={36} />
                    Cô đang gọi!
                  </a>
                )}
              </>
            ) : undefined
          }
        >
          {!online && inClass && path !== '/bai-co-giao' && (
            <p className="s-banner" role="status">
              <Icon name="canh-bao" size={32} />
              Chưa có mạng.
            </p>
          )}
          {body}
        </AppShell>
      </div>
      {locked && <LockOverlay />}
    </>
  )
}
