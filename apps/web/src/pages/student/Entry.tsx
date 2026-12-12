import {
  ANIMAL_IDS,
  ANIMAL_LABELS,
  type AnimalId,
  type JoinClassResponse,
  type StudentRef,
  type StudentSession,
} from '@vonhac/contracts'
import { useEffect, useRef, useState } from 'react'
import { errorCode, isNetworkError, useApi } from '@/shared/api'
import { ANIMALS } from '@/shared/assets/proto'
import { Avatar, Icon, tintOf } from '@/shared/ui'
import { Mascot } from './parts'

const CODE_RE = /^[A-Za-z]{3}-?\d{4}$/
const normalize = (c: string) => {
  const t = c.trim().toUpperCase().replace(/-/g, '')
  return `${t.slice(0, 3)}-${t.slice(3)}`
}

type JoinError = 'trong' | 'dinh-dang' | 'khong-tim' | 'mang' | 'cho'
const JOIN_ERR: Record<JoinError, string> = {
  trong: 'Em gõ mã lớp nhé!',
  'dinh-dang': 'Mã có 3 chữ và 4 số, ví dụ SQV-2058.',
  'khong-tim': 'Chưa thấy lớp này. Hỏi cô nhé!',
  mang: 'Chưa có mạng. Em thử lại nhé!',
  cho: 'Chờ một chút rồi thử lại nhé!',
}

interface Joined {
  code: string
  info: JoinClassResponse
}

/** Join by class code (or QR link `?ma=CODE`), pick your own name, answer the 4-animal code if the class has one. */
export function Entry({
  prefill,
  onDone,
}: {
  prefill: string | null
  onDone: (s: StudentSession) => void
}) {
  const [joined, setJoined] = useState<Joined | null>(null)
  const [who, setWho] = useState<StudentRef | null>(null)
  // The QR link is used once: "Sai lớp" goes back to an empty form, not straight into the same class.
  const [link, setLink] = useState(prefill)
  if (!joined) return <Join prefill={link} onJoined={setJoined} />
  if (!who)
    return (
      <PickName
        joined={joined}
        onBack={() => {
          setLink(null)
          setJoined(null)
        }}
        onPick={setWho}
        onDone={onDone}
      />
    )
  return <PicCode joined={joined} who={who} onBack={() => setWho(null)} onDone={onDone} />
}

function Join({ prefill, onJoined }: { prefill: string | null; onJoined: (j: Joined) => void }) {
  const api = useApi()
  const [code, setCode] = useState(prefill ?? '')
  const [err, setErr] = useState<JoinError | null>(null)
  const [busy, setBusy] = useState(false)
  const auto = useRef(false)

  const submit = async (raw: string) => {
    const c = raw.trim().toUpperCase()
    if (!c) return setErr('trong')
    if (!CODE_RE.test(c)) return setErr('dinh-dang')
    setBusy(true)
    try {
      const info = await api.hsJoin({ code: normalize(c) })
      onJoined({ code: normalize(c), info })
    } catch (e) {
      setErr(isNetworkError(e) ? 'mang' : errorCode(e) === 'rate-limited' ? 'cho' : 'khong-tim')
      setBusy(false)
    }
  }
  // A scanned QR card (`/?ma=SQV-2058`) goes straight to the names.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, on mount
  useEffect(() => {
    if (prefill && !auto.current) {
      auto.current = true
      void submit(prefill)
    }
  }, [])

  return (
    <div className="s-center">
      <Mascot say={err ? ['qr', 'canh-bao'] : ['qr', 'dan']} size={170} sad={!!err} />
      <h1 className="s-title">Vào lớp nhé!</h1>
      <form
        className="s-tile s-code"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit(code)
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
        <button type="submit" className="s-go" disabled={busy}>
          <Icon name="xong" size={40} tone="on-dark" />
          Vào lớp
        </button>
      </form>
      <p className="s-sub">
        <Icon name="qr" size={36} />
        Hoặc quét mã QR trên thẻ của em
      </p>
    </div>
  )
}

function PickName({
  joined,
  onBack,
  onPick,
  onDone,
}: {
  joined: Joined
  onBack: () => void
  onPick: (s: StudentRef) => void
  onDone: (s: StudentSession) => void
}) {
  const api = useApi()
  const [err, setErr] = useState(false)
  const choose = async (s: StudentRef) => {
    if (joined.info.pictureCodeRequired) return onPick(s)
    try {
      const r = await api.hsPick({ code: joined.code, studentId: s.id })
      onDone(r.session)
    } catch {
      setErr(true)
    }
  }
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot size={110} />
        <div>
          <h1 className="s-title">Em là ai?</h1>
          <p className="s-sub">Lớp {joined.info.class.name}</p>
        </div>
        <button type="button" className="s-back" onClick={onBack}>
          <Icon name="quay-lai" size={32} />
          Sai lớp
        </button>
      </div>
      {err && (
        <p className="s-error" role="alert">
          <Icon name="canh-bao" size={32} />
          Chưa vào được. Em thử lại nhé!
        </p>
      )}
      {joined.info.roster.length === 0 ? (
        <p className="s-assign s-state-box">
          <Icon name="hoc-sinh" size={64} />
          <strong>Lớp chưa có tên bạn nào. Hỏi cô nhé!</strong>
        </p>
      ) : (
        <ul className="s-names">
          {joined.info.roster.map((s) => (
            <li key={s.id}>
              <button type="button" className="s-name" onClick={() => void choose(s)}>
                <Avatar animal={s.animal} tint={tintOf(s.color)} size={84} />
                <span>{s.displayName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PicCode({
  joined,
  who,
  onBack,
  onDone,
}: {
  joined: Joined
  who: StudentRef
  onBack: () => void
  onDone: (s: StudentSession) => void
}) {
  const api = useApi()
  const [pick, setPick] = useState<AnimalId[]>([])
  const [wrong, setWrong] = useState(0)
  const [bad, setBad] = useState(false)
  const [net, setNet] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const choose = async (id: AnimalId) => {
    if (bad || pick.length >= 4) return
    const next = [...pick, id]
    setPick(next)
    if (next.length < 4) return
    try {
      const r = await api.hsPick({ code: joined.code, studentId: who.id, pictureCode: next })
      onDone(r.session)
    } catch (e) {
      setNet(isNetworkError(e))
      setBad(true)
      setWrong((n) => n + 1)
      setTimeout(() => {
        if (!alive.current) return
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
          <Avatar animal={who.animal} tint={tintOf(who.color)} size={72} />
          <div>
            <h1 className="s-title" style={{ fontSize: 30 }}>
              {who.displayName}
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
          {net
            ? 'Chưa có mạng. Em thử lại nhé!'
            : stuck
              ? 'Hỏi cô giúp em nhé!'
              : 'Chưa đúng. Em thử lại nhé!'}
        </p>
      )}
      <div className="s-animals">
        {ANIMAL_IDS.map((id) => {
          const a = ANIMALS.find((x) => x.id === id)
          return (
            <button
              key={id}
              type="button"
              className="s-animal"
              onClick={() => void choose(id)}
              aria-label={ANIMAL_LABELS[id]}
              data-animal={id}
            >
              <img src={a?.src} alt="" width={84} height={84} />
            </button>
          )
        })}
      </div>
      <button type="button" className="s-back" onClick={onBack}>
        <Icon name="quay-lai" size={32} />
        Không phải em
      </button>
    </div>
  )
}
