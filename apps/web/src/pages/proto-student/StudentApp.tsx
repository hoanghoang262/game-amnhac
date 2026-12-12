import { useEffect, useState } from 'react'
import { ANIMALS, PROTO_ART } from '@/shared/assets/proto'
import { go, hrefTo } from '@/shared/lib/hash-router'
import { useLiveFollower } from '@/shared/lib/live-channel'
import { useProtoState } from '@/shared/lib/proto-state'
import {
  CLASSES,
  findClassByCode,
  type MockClass,
  type MockStudent,
  picCodeOf,
  STEP_TYPES,
  STUDENT_ASSIGNMENTS,
  type StudentAssignment,
} from '@/shared/mock/data'
import { AppShell, Avatar, Icon, type IconName, StarRating } from '@/shared/ui'
import './student.css'

// ---------- who is using this tablet ----------
const DEFAULT_CLASS = CLASSES.find((c) => c.id === '2A3') ?? (CLASSES[0] as MockClass)
const KEY = 'vonhac-proto-student'
interface Session {
  classId: string
  studentId: string
}
function getSession(): { cls: MockClass; me: MockStudent } {
  let s: Session | null = null
  try {
    s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
  } catch {
    s = null
  }
  const cls = CLASSES.find((c) => c.id === s?.classId) ?? DEFAULT_CLASS
  const me = cls.students.find((x) => x.id === s?.studentId) ?? (cls.students[0] as MockStudent)
  return { cls, me }
}
function setSession(s: Session): void {
  localStorage.setItem(KEY, JSON.stringify(s))
}

function Mascot({ say, size = 150, sad }: { say?: IconName[]; size?: number; sad?: boolean }) {
  return (
    <div className="s-mascot" data-sad={sad || undefined}>
      <img src={PROTO_ART.mascot} alt="" width={size} height={size} />
      {say && (
        <div className="s-bubble" aria-hidden="true">
          {say.map((n) => (
            <Icon key={n} name={n} size={48} />
          ))}
        </div>
      )}
    </div>
  )
}

const CODE_RE = /^[A-Z]{3}-?\d{4}$/
type JoinError = 'trong' | 'dinh-dang' | 'khong-tim'
const JOIN_ERR: Record<JoinError, string> = {
  trong: 'Em gõ mã lớp nhé!',
  'dinh-dang': 'Mã có 3 chữ và 4 số, ví dụ SQV-2058.',
  'khong-tim': 'Chưa thấy lớp này. Hỏi cô nhé!',
}

function Join() {
  const [code, setCode] = useState('')
  const [err, setErr] = useState<JoinError | null>(null)
  const submit = () => {
    const c = code.trim().toUpperCase()
    if (!c) return setErr('trong')
    if (!CODE_RE.test(c)) return setErr('dinh-dang')
    const cls = findClassByCode(c.includes('-') ? c : `${c.slice(0, 3)}-${c.slice(3)}`)
    if (!cls) return setErr('khong-tim')
    go('hs', 'ten', cls.id)
  }
  return (
    <div className="s-center">
      <Mascot say={err ? ['qr', 'canh-bao'] : ['qr', 'dan']} size={170} sad={!!err} />
      <h1 className="s-title">Vào lớp nhé!</h1>
      <div className="s-two">
        <button
          type="button"
          className="s-tile s-scan"
          onClick={() => go('hs', 'ten', DEFAULT_CLASS.id)}
        >
          <span className="s-viewfinder" aria-hidden="true">
            <Icon name="qr" size={72} />
          </span>
          <strong>Quét mã QR</strong>
        </button>
        <form
          className="s-tile s-code"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <label>
            <span className="s-label">Gõ mã lớp</span>
            <input
              className="s-codeinput"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase())
                setErr(null)
              }}
              placeholder="SQV-2058"
              autoComplete="off"
              maxLength={8}
              aria-invalid={err !== null}
              aria-describedby={err ? 'join-err' : undefined}
              data-shake={err !== null}
            />
          </label>
          {err && (
            <p id="join-err" className="s-error" role="alert">
              <Icon name="canh-bao" size={32} />
              {JOIN_ERR[err]}
            </p>
          )}
          <button type="submit" className="s-go">
            <Icon name="xong" size={40} tone="on-dark" />
            Vào lớp
          </button>
          <p className="s-proto-hint">Bản mẫu: thử mã {DEFAULT_CLASS.code}</p>
        </form>
      </div>
    </div>
  )
}

function PickName({ classId }: { classId?: string }) {
  const cls = CLASSES.find((c) => c.id === classId) ?? DEFAULT_CLASS
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot size={110} />
        <div>
          <h1 className="s-title">Em là ai?</h1>
          <p className="s-sub">Lớp {cls.id}</p>
        </div>
        <a className="s-back" href={hrefTo('hs')}>
          <Icon name="quay-lai" size={32} />
          Sai lớp
        </a>
      </div>
      <ul className="s-names">
        {cls.students.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              className="s-name"
              onClick={() => {
                if (cls.picCode) go('hs', 'ma-hinh', cls.id, s.id)
                else {
                  setSession({ classId: cls.id, studentId: s.id })
                  go('hs', 'trang-chinh')
                }
              }}
            >
              <Avatar animal={s.animal} tint={s.tint} size={84} />
              <span>{s.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PicCode({ classId, studentId }: { classId?: string; studentId?: string }) {
  const cls = CLASSES.find((c) => c.id === classId) ?? DEFAULT_CLASS
  const me = cls.students.find((s) => s.id === studentId) ?? (cls.students[0] as MockStudent)
  const secret = picCodeOf(cls, me.id)
  const [pick, setPick] = useState<string[]>([])
  const [wrong, setWrong] = useState(0)
  const [bad, setBad] = useState(false)
  const choose = (id: string) => {
    if (bad || pick.length >= 4) return
    const next = [...pick, id]
    setPick(next)
    if (next.length < 4) return
    if (next.every((x, i) => x === secret[i])) {
      setSession({ classId: cls.id, studentId: me.id })
      go('hs', 'trang-chinh')
    } else {
      setBad(true)
      setWrong((n) => n + 1)
      setTimeout(() => {
        setPick([])
        setBad(false)
      }, 1100)
    }
  }
  const stuck = wrong >= 3
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={bad ? ['canh-bao'] : ['khoa']} size={110} sad={bad} />
        <div className="s-who">
          <Avatar animal={me.animal} tint={me.tint} size={72} />
          <div>
            <h1 className="s-title" style={{ fontSize: 30 }}>
              {me.name}
            </h1>
            <p className="s-sub" style={{ fontSize: 22 }}>
              Chọn 4 con vật của em
            </p>
          </div>
        </div>
      </div>
      <div className="s-slots" role="group" aria-label="Mã hình của em" data-shake={bad}>
        {[0, 1, 2, 3].map((i) => {
          const a = ANIMALS.find((x) => x.id === pick[i])
          return (
            <button
              key={i.toString()}
              type="button"
              className="s-slot"
              aria-label={a ? a.name : `Ô trống ${i + 1}`}
              onClick={() => !bad && setPick((p) => p.slice(0, i))}
            >
              {a ? <img src={a.src} alt="" width={72} height={72} /> : null}
            </button>
          )
        })}
      </div>
      {bad && (
        <p className="s-error" role="alert">
          <Icon name="canh-bao" size={32} />
          {stuck ? 'Hỏi cô giúp em nhé!' : 'Chưa đúng. Em thử lại nhé!'}
        </p>
      )}
      <div className="s-animals">
        {ANIMALS.map((a) => (
          <button
            key={a.id}
            type="button"
            className="s-animal"
            onClick={() => choose(a.id)}
            aria-label={a.name}
            data-animal={a.id}
          >
            <img src={a.src} alt="" width={84} height={84} />
          </button>
        ))}
      </div>
      <a className="s-back" href={hrefTo('hs', 'ten', cls.id)}>
        <Icon name="quay-lai" size={32} />
        Không phải em
      </a>
      <p className="s-proto-hint">
        Bản mẫu, mã đúng:{' '}
        {secret.map((id, i) => (
          <img
            key={`${id}-${i.toString()}`}
            src={ANIMALS.find((a) => a.id === id)?.src}
            alt={id}
            width={28}
            height={28}
          />
        ))}
      </p>
    </div>
  )
}

const TILES: {
  id: string
  label: string
  icon: IconName
  color: string
  to?: string[]
  href?: string
}[] = [
  { id: 'vo', label: 'Vở sáng tạo', icon: 'not-nhac', color: 'var(--note-fa)', href: '/' },
  { id: 'dan', label: 'Đàn cầu vồng', icon: 'dan', color: 'var(--note-la)', href: '/' },
  {
    id: 'hat',
    label: 'Bài hát của lớp',
    icon: 'bai-hat',
    color: 'var(--note-re)',
    to: ['bai-hat'],
  },
  {
    id: 'suu',
    label: 'Bộ sưu tập',
    icon: 'bo-suu-tap',
    color: 'var(--note-si)',
    to: ['bo-suu-tap'],
  },
]

function Home() {
  const { me } = getSession()
  const todo = STUDENT_ASSIGNMENTS.filter((a) => a.state === 'chua-lam').length
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot size={110} />
        <div>
          <h1 className="s-title">Trang chính của em</h1>
          <p className="s-sub">Chào {me.name.split(' ').slice(-1)[0]}!</p>
        </div>
      </div>
      <a className="s-tile s-hero" href={hrefTo('hs', 'bai-co-giao')}>
        <span className="s-tile-ico" style={{ background: 'var(--sh-primary)' }}>
          <Icon name="bai-tap" size={64} tone="on-dark" />
          {todo > 0 && (
            <span className="s-badge" role="img" aria-label={`${todo} bài chưa làm`}>
              {todo}
            </span>
          )}
        </span>
        <strong>Bài cô giao</strong>
      </a>
      <div className="s-tiles">
        {TILES.map((t) => (
          <a key={t.id} className="s-tile s-big" href={t.href ?? hrefTo('hs', ...(t.to ?? []))}>
            <span className="s-tile-ico" style={{ background: t.color }}>
              <Icon name={t.icon} size={48} tone="on-dark" />
            </span>
            <strong>{t.label}</strong>
          </a>
        ))}
      </div>
    </div>
  )
}

const STATE = {
  'chua-lam': { icon: 'chua-lam', label: 'Chưa làm', tone: 'todo' },
  'da-nop': { icon: 'da-nop', label: 'Đã nộp', tone: 'sent' },
  'da-xem': { icon: 'da-xem', label: 'Cô đã xem', tone: 'seen' },
} as const

function AssignCard({ a }: { a: StudentAssignment }) {
  const st = STATE[a.state]
  return (
    <li className="s-assign" data-tone={st.tone}>
      <span className="s-tile-ico" style={{ background: 'var(--note-fa)' }}>
        <Icon name={a.icon} size={48} tone="on-dark" />
      </span>
      <div className="s-assign-body">
        <strong>{a.title}</strong>
        <span className="s-state">
          <Icon name={st.icon} size={32} />
          {st.label}
          {a.state === 'da-xem' && <StarRating value={a.stars} size="lg" />}
        </span>
        <small>{a.due}</small>
      </div>
      <a
        className="s-go"
        href="/"
        aria-label={`${a.state === 'chua-lam' ? 'Làm bài' : 'Xem'} ${a.title}`}
      >
        <Icon name={a.state === 'chua-lam' ? 'phat' : 'da-xem'} size={36} tone="on-dark" />
        {a.state === 'chua-lam' ? 'Làm bài' : 'Xem'}
      </a>
    </li>
  )
}

function Assignments() {
  const state = useProtoState()
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={['bai-tap']} size={100} />
        <h1 className="s-title">Bài cô giao</h1>
      </div>
      {state === 'offline' && (
        <p className="s-banner" role="status">
          <Icon name="canh-bao" size={32} />
          Chưa có mạng. Bài làm của em được giữ lại.
        </p>
      )}
      {state === 'loading' ? (
        <ul className="s-assigns" aria-busy="true" aria-label="Đang tải">
          {[0, 1, 2].map((i) => (
            <li key={i} className="s-assign">
              <span className="sh-skel" style={{ width: 96, height: 96, borderRadius: 28 }} />
              <span className="sh-skel" style={{ flex: 1, height: 28 }} />
            </li>
          ))}
        </ul>
      ) : state === 'error' ? (
        <div className="s-assign s-state-box" role="alert">
          <Icon name="canh-bao" size={64} />
          <button type="button" className="s-go" onClick={() => location.reload()}>
            <Icon name="lam-lai" size={36} tone="on-dark" />
            Thử lại
          </button>
        </div>
      ) : state === 'empty' ? (
        <div className="s-assign s-state-box">
          <Icon name="bai-tap" size={64} />
          <strong>Chưa có bài mới. Em đi chơi đàn nhé!</strong>
        </div>
      ) : (
        <ul className="s-assigns">
          {STUDENT_ASSIGNMENTS.map((a) => (
            <AssignCard key={a.id} a={a} />
          ))}
        </ul>
      )}
    </div>
  )
}

function Collection() {
  const stickers = [
    PROTO_ART.heart,
    PROTO_ART.star,
    PROTO_ART.sun,
    PROTO_ART.rainbow,
    PROTO_ART.bell,
    PROTO_ART.daisy,
  ]
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={['sao']} size={100} />
        <div>
          <h1 className="s-title">Bộ sưu tập của em</h1>
          <p className="s-sub">
            <StarRating value={3} size="lg" /> 7 sao
          </p>
        </div>
      </div>
      <ul className="s-stickers">
        {stickers.map((src, i) => (
          <li key={src} data-locked={i > 3}>
            <img src={src} alt="" width={120} height={120} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function Songs() {
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={['bai-hat']} size={100} />
        <h1 className="s-title">Bài hát của lớp</h1>
      </div>
      <ul className="s-assigns">
        {['Con cò bé bé', 'Lý cây xanh', 'Chú ếch con'].map((t) => (
          <li className="s-assign" key={t}>
            <span className="s-tile-ico" style={{ background: 'var(--note-re)' }}>
              <Icon name="bai-hat" size={48} tone="on-dark" />
            </span>
            <div className="s-assign-body">
              <strong>{t}</strong>
            </div>
            <a className="s-go" href="/" aria-label={`Chơi bài ${t}`}>
              <Icon name="phat" size={36} tone="on-dark" />
              Chơi
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Live() {
  const live = useLiveFollower()
  const step = live.steps[live.stepIndex]
  const icon = STEP_TYPES.find((t) => t.type === step?.type)?.icon ?? 'chieu-tv'
  return (
    <div className="s-center s-live">
      <Mascot size={150} />
      <div className="s-lookup">
        <Icon name={icon} size={96} />
      </div>
      <h1 className="s-title">Cô đang dạy</h1>
      <div
        className="s-dots"
        role="img"
        aria-label={`Bước ${live.stepIndex + 1} trên ${live.steps.length}`}
      >
        {live.steps.map((s, i) => (
          <i key={s.id} data-on={i <= live.stepIndex} />
        ))}
      </div>
      {live.pushed && (
        <a className="s-go" href="/">
          <Icon name="phat" size={36} tone="on-dark" />
          Làm bài: {live.pushed}
        </a>
      )}
    </div>
  )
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

/** Student shell (kids 6-9): pictures first, big targets. Routes under #/hs. */
export function ProtoStudent({ route }: { route: string[] }) {
  const [screen = '', p1, p2] = route
  const live = useLiveFollower()
  const inClass = screen !== '' && screen !== 'ten' && screen !== 'ma-hinh'
  const locked = inClass && live.active && live.locked
  const { me, cls } = getSession()
  useEffect(() => {
    document.title = locked ? 'Nhìn lên bảng' : 'Vở nhạc sáng tạo · Bản mẫu'
  }, [locked])
  let body: React.ReactNode
  switch (screen) {
    case 'ten':
      body = <PickName classId={p1} />
      break
    case 'ma-hinh':
      body = <PicCode classId={p1} studentId={p2} />
      break
    case 'trang-chinh':
      body = <Home />
      break
    case 'bai-co-giao':
      body = <Assignments />
      break
    case 'bo-suu-tap':
      body = <Collection />
      break
    case 'bai-hat':
      body = <Songs />
      break
    case 'tiet':
      body = <Live />
      break
    default:
      body = <Join />
  }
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
                {screen !== 'trang-chinh' && (
                  <a
                    className="s-home"
                    href={hrefTo('hs', 'trang-chinh')}
                    aria-label="Về trang chính"
                  >
                    <Icon name="trang-chu" size={36} />
                  </a>
                )}
                <span className="s-me">
                  <Avatar animal={me.animal} tint={me.tint} size={52} />
                  <b>{me.name}</b>
                </span>
                <a className="s-switch" href={hrefTo('hs', 'ten', cls.id)}>
                  <Icon name="hoc-sinh" size={32} />
                  Đổi bạn
                </a>
                <span style={{ flex: 1 }} />
                {live.active && screen !== 'tiet' && (
                  <a className="s-call" href={hrefTo('hs', 'tiet')}>
                    <Icon name="goi-lop" size={36} />
                    Cô đang gọi!
                  </a>
                )}
              </>
            ) : undefined
          }
        >
          {body}
        </AppShell>
      </div>
      {locked && <LockOverlay />}
    </>
  )
}
