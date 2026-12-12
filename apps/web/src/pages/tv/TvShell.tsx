import { applyEvent, type PublicLiveSession } from '@vonhac/contracts'
import { useEffect, useState } from 'react'
import { useApi } from '@/shared/api'
import { PROTO_ART } from '@/shared/assets/proto'
import { AppShell, Icon } from '@/shared/ui'
import { Stage } from './Stage'
import './tv.css'

/** How long the TV waits for the first snapshot before it says it cannot find the lesson. */
const CONNECT_TIMEOUT_MS = 10_000

type Phase = 'connecting' | 'live' | 'ended' | 'error'

function Message({
  icon,
  title,
  hint,
}: {
  icon: 'chieu-tv' | 'canh-bao' | 'xong'
  title: string
  hint?: string
}) {
  return (
    <div className="tv-center" data-testid="tv-message">
      <img src={PROTO_ART.mascot} alt="" width={220} height={220} />
      <Icon name={icon} size={96} />
      <h1 className="tv-h1">{title}</h1>
      {hint && <p className="tv-hint">{hint}</p>}
    </div>
  )
}

/** Class TV (1280x720): one public step at a time, huge type, high contrast. Public page, read only. */
export function TvShell({ code }: { code: string }) {
  const api = useApi()
  const [session, setSession] = useState<PublicLiveSession | null>(null)
  const [timedOut, setTimedOut] = useState(false)
  const [closed, setClosed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reconnects
  useEffect(() => {
    let current: PublicLiveSession | null = null
    let last = 0
    let live = true
    setTimedOut(false)
    setClosed(false)
    const timer = setTimeout(() => live && !current && setTimedOut(true), CONNECT_TIMEOUT_MS)
    const off = api.subscribeTv(
      code,
      (e) => {
        if (!live) return
        // A gap in `seq` means events were missed: reconnect and start from a fresh snapshot.
        if (e.type !== 'state' && e.seq !== last + 1) {
          setAttempt((n) => n + 1)
          return
        }
        last = e.seq
        current = applyEvent(current, e)
        setSession(current)
      },
      // The server refused the stream for good (unknown code): say so now, not after the timeout.
      (st) => live && st === 'closed' && !current && setClosed(true),
    )
    return () => {
      live = false
      clearTimeout(timer)
      off()
    }
  }, [api, code, attempt])

  useEffect(() => {
    document.title = 'Màn hình lớp'
  }, [])

  const phase: Phase = session
    ? session.ended
      ? 'ended'
      : 'live'
    : timedOut || closed
      ? 'error'
      : 'connecting'
  const dark = session?.theme === 'dark'
  const step = session ? session.steps[Math.min(session.stepIndex, session.steps.length - 1)] : null

  return (
    <AppShell density="tv" className="tv-app">
      <div
        className="tv-frame"
        data-tv-theme={dark ? 'dark' : 'light'}
        data-step={phase === 'live' ? step?.type : undefined}
        data-state={phase}
        data-testid="tv-stage"
      >
        {phase === 'connecting' && (
          <Message icon="chieu-tv" title="Đang chờ cô bắt đầu…" hint={`Mã màn hình: ${code}`} />
        )}
        {phase === 'error' && (
          <div className="tv-center" data-testid="tv-message">
            <img src={PROTO_ART.mascot} alt="" width={220} height={220} />
            <Icon name="canh-bao" size={96} />
            <h1 className="tv-h1">Chưa thấy tiết học này</h1>
            <p className="tv-hint">Kiểm tra mã màn hình ({code}) hoặc mạng, rồi thử lại.</p>
            <button
              type="button"
              className="tactile-btn"
              data-variant="primary"
              onClick={() => setAttempt((n) => n + 1)}
            >
              <Icon name="lam-lai" size={32} tone="on-dark" />
              Thử lại
            </button>
          </div>
        )}
        {phase === 'ended' && (
          <Message icon="xong" title="Tiết học đã kết thúc" hint="Cảm ơn cả lớp!" />
        )}
        {phase === 'live' && session && step && (
          <>
            {session.locked && (
              <div className="tv-lock">
                <Icon name="khoa" size={32} tone="on-dark" />
                Máy học sinh đang khoá
              </div>
            )}
            <Stage step={step} session={session} tone={dark ? 'on-dark' : 'ink'} />
            <div className="tv-dots" aria-hidden="true">
              {session.steps.map((s, i) => (
                <i key={s.id} data-on={i === session.stepIndex} />
              ))}
            </div>
            <span className="sr-only" aria-live="polite" data-testid="tv-title">
              {step.title}
            </span>
          </>
        )}
      </div>
    </AppShell>
  )
}
