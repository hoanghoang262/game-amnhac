import { useEffect, useState } from 'react'
import { PROTO_ART } from '@/shared/assets/proto'
import { type LiveState, useLiveFollower } from '@/shared/lib/live-channel'
import { TEAMS } from '@/shared/mock/data'
import { samplePaper } from '@/shared/mock/pieces'
import { AppShell, Avatar, Icon, StarRating } from '@/shared/ui'
import { Piano } from '@/widgets/piano-dock'
import { BeadRow, StaffView } from '@/widgets/sketchbook-page'
import './tv.css'

const NOTES = [
  ['Đô', 'var(--note-do)'],
  ['Rê', 'var(--note-re)'],
  ['Mi', 'var(--note-mi)'],
  ['Pha', 'var(--note-fa)'],
  ['Son', 'var(--note-son)'],
  ['La', 'var(--note-la)'],
  ['Si', 'var(--note-si)'],
] as const

function Countdown({ end, tone }: { end: number | null; tone: 'ink' | 'on-dark' }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!end) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [end])
  const ms = end ? Math.max(0, end - now) : 120000
  const s = Math.ceil(ms / 1000)
  return (
    <div className="tv-center" data-low={end !== null && s <= 10}>
      <Icon name="dong-ho" size={96} tone={tone} />
      <div className="tv-clock">
        {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}
      </div>
      <p className="tv-hint">{end ? 'Tự sáng tác nào!' : 'Sẵn sàng…'}</p>
    </div>
  )
}

function Stage({
  type,
  title,
  scores,
  countdownEnd,
  className,
  tone,
  showcase,
}: {
  showcase: LiveState['showcase']
  tone: 'ink' | 'on-dark'
  type: string
  title: string
  scores: number[]
  countdownEnd: number | null
  className: string
}) {
  switch (type) {
    case 'chao-lop':
      return (
        <div className="tv-center">
          <img src={PROTO_ART.mascot} alt="" width={300} height={300} />
          <h1 className="tv-h1">Chào cả lớp!</h1>
          <p className="tv-hint">Lớp {className}</p>
        </div>
      )
    case 'dan-lon':
      return (
        <div className="tv-piano">
          <h1 className="tv-h2">{title}</h1>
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
    case 'bai-hay': {
      const sc = showcase ?? {
        name: 'Trần Gia Bảo',
        animal: 'chim' as const,
        tint: 2,
        stars: 3,
        grade: 2 as const,
        idx: 1,
      }
      const paper = samplePaper(sc.grade, sc.idx)
      return (
        <div className="tv-showcase">
          <div className="tv-who">
            <Avatar animal={sc.animal} tint={sc.tint} size={120} />
            <div>
              <h1 className="tv-h2">{sc.name}</h1>
              {sc.stars > 0 && <StarRating value={sc.stars} size="lg" />}
            </div>
          </div>
          <div className="tv-paper ro-staff">
            {paper.level === 1 ? (
              <BeadRow piece={paper.piece} fixedWidth={900} />
            ) : (
              <StaffView piece={paper.piece} level={paper.level} colorNotes interactive={false} />
            )}
          </div>
        </div>
      )
    }
    case 'thi-dua': {
      // Bars start at a zero baseline: each fill is a % of its own track, the leader fills the track.
      const max = Math.max(...scores, 1)
      return (
        <div className="tv-board">
          <h1 className="tv-h2">Bảng thi đua đội</h1>
          <div className="tv-bars">
            {TEAMS.map((t, i) => {
              const score = scores[i] ?? 0
              return (
                <div key={t.id} className="tv-bar">
                  <b>{score}</b>
                  <div className="tv-track">
                    <i
                      data-testid="tv-bar-fill"
                      data-score={score}
                      style={{ height: `${(score / max) * 100}%`, background: t.color }}
                    />
                  </div>
                  <span>{t.name}</span>
                </div>
              )
            })}
          </div>
        </div>
      )
    }
    case 'dem-nguoc':
      return <Countdown end={countdownEnd} tone={tone} />
    default:
      return (
        <div className="tv-center">
          <h1 className="tv-h1">{title}</h1>
        </div>
      )
  }
}

/** Class TV shell (1280x720): one step at a time, huge type, high contrast. Follows the teacher tab. */
export function ProtoTv() {
  const live = useLiveFollower()
  const dark = live.tvTheme === 'dark'
  const idx = Math.min(live.stepIndex, live.steps.length - 1)
  const step = live.steps[idx]
  return (
    <AppShell density="tv" className="tv-app">
      <div
        className="tv-frame"
        data-tv-theme={dark ? 'dark' : 'light'}
        data-step={step?.type}
        data-testid="tv-stage"
      >
        {live.locked && (
          <div className="tv-lock">
            <Icon name="khoa" size={32} tone="on-dark" />
            Máy học sinh đang khoá
          </div>
        )}
        {step && (
          <Stage
            type={step.type}
            title={step.title}
            scores={live.scores}
            countdownEnd={live.countdownEnd}
            className={live.className}
            tone={dark ? 'on-dark' : 'ink'}
            showcase={live.showcase}
          />
        )}
        <div className="tv-dots" aria-hidden="true">
          {live.steps.map((s, i) => (
            <i key={s.id} data-on={i === idx} />
          ))}
        </div>
        <span className="sr-only" aria-live="polite" data-testid="tv-title">
          {step?.title}
        </span>
      </div>
    </AppShell>
  )
}
