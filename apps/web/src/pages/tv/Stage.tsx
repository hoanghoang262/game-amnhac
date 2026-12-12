import {
  type PublicLessonStep,
  type PublicLiveSession,
  TEAM_IDS,
  TEAM_LABELS,
} from '@vonhac/contracts'
import { parsePage } from '@vonhac/core'
import { useEffect, useMemo, useState } from 'react'
import { PROTO_ART } from '@/shared/assets/proto'
import { Avatar, Icon, tintOf } from '@/shared/ui'
import { Piano } from '@/widgets/piano-dock'
import { BeadRow, StaffView } from '@/widgets/sketchbook-page'

const NOTES = [
  ['Đô', 'var(--note-do)'],
  ['Rê', 'var(--note-re)'],
  ['Mi', 'var(--note-mi)'],
  ['Pha', 'var(--note-fa)'],
  ['Son', 'var(--note-son)'],
  ['La', 'var(--note-la)'],
  ['Si', 'var(--note-si)'],
] as const

const TEAM_COLOR = {
  'trong-hoi': 'var(--team-trong-hoi)',
  'mua-lan': 'var(--team-mua-lan)',
  'thanh-am': 'var(--team-thanh-am)',
  'sac-mau': 'var(--team-sac-mau)',
} as const

function Countdown({ seconds, tone }: { seconds: number; tone: 'ink' | 'on-dark' }) {
  // Starts when the step appears on the TV; the server only says which step is current.
  const [end] = useState(() => Date.now() + seconds * 1000)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [])
  const s = Math.max(0, Math.ceil((end - now) / 1000))
  return (
    <div className="tv-center" data-low={s <= 10}>
      <Icon name="dong-ho" size={96} tone={tone} />
      <div className="tv-clock" data-testid="tv-clock">
        {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
      </div>
    </div>
  )
}

function Spotlight({ session }: { session: PublicLiveSession }) {
  const sp = session.spotlight
  const parsed = useMemo(() => (sp ? parsePage(sp.page) : null), [sp])
  if (!sp || !parsed?.ok)
    return (
      <div className="tv-center">
        <Icon name="da-xem" size={120} />
        <h1 className="tv-h1">Chờ cô chọn bài hay…</h1>
      </div>
    )
  const page = parsed.page
  return (
    <div className="tv-showcase">
      <div className="tv-who">
        <Avatar animal={sp.author.animal} tint={tintOf(sp.author.color)} size={120} />
        <div>
          <h1 className="tv-h2">{sp.author.displayName}</h1>
        </div>
      </div>
      <div className="tv-paper ro-staff">
        {page.level === 1 ? (
          <BeadRow piece={page.piece} fixedWidth={900} />
        ) : (
          <StaffView piece={page.piece} level={page.level} colorNotes interactive={false} />
        )}
      </div>
    </div>
  )
}

/** What the big screen shows for one lesson step (public data only). */
export function Stage({
  step,
  session,
  tone,
}: {
  step: PublicLessonStep
  session: PublicLiveSession
  tone: 'ink' | 'on-dark'
}) {
  switch (step.type) {
    case 'chao-lop':
      return (
        <div className="tv-center">
          <img src={PROTO_ART.mascot} alt="" width={300} height={300} />
          <h1 className="tv-h1">Chào cả lớp!</h1>
          <p className="tv-hint" data-testid="tv-class">
            Lớp {session.className}
          </p>
        </div>
      )
    case 'dan-lon':
      return (
        <div className="tv-piano">
          <h1 className="tv-h2">{step.title}</h1>
          <div className="tv-piano-box">
            <Piano labelMode="solfege" coloredKeys />
          </div>
        </div>
      )
    case 'thu-thach':
      return (
        <div className="tv-center">
          <Icon name="nghe" size={120} tone={tone} />
          <h1 className="tv-h1">Nghe và đoán nốt</h1>
          <div className="tv-notes">
            {NOTES.map(([n, c]) => (
              <span key={n} style={{ background: c }}>
                {n}
              </span>
            ))}
          </div>
        </div>
      )
    case 'bai-hay':
      return <Spotlight session={session} />
    case 'thi-dua': {
      // Each fill is a % of its own track from a zero baseline; the leader fills the track.
      const scores = TEAM_IDS.map((t) => session.teamScores[t])
      const max = Math.max(...scores, 1)
      return (
        <div className="tv-board">
          <h1 className="tv-h2">Bảng thi đua đội</h1>
          <div className="tv-bars">
            {TEAM_IDS.map((t) => {
              const score = session.teamScores[t]
              return (
                <div
                  key={t}
                  className="tv-bar"
                  style={{ '--team': TEAM_COLOR[t] } as React.CSSProperties}
                >
                  <b>{score}</b>
                  <div className="tv-track">
                    <i
                      data-testid="tv-bar-fill"
                      data-score={score}
                      style={{ height: `${(score / max) * 100}%`, background: TEAM_COLOR[t] }}
                    />
                  </div>
                  <span>{TEAM_LABELS[t]}</span>
                </div>
              )
            })}
          </div>
        </div>
      )
    }
    case 'dong-ho':
      return <Countdown key={step.id} seconds={step.seconds} tone={tone} />
    case 'bai-hat':
      return (
        <div className="tv-center">
          <Icon name="bai-hat" size={120} tone={tone} />
          <h1 className="tv-h1">{step.title}</h1>
        </div>
      )
    default:
      return (
        <div className="tv-center">
          <h1 className="tv-h1">{(step as PublicLessonStep).title}</h1>
        </div>
      )
  }
}
