import { useState } from 'react'
import { DEFAULT_TIMER, type TimerConfig, type TimerMode } from '../lib/toolWorkspace'
import '../styles/timer-tool.css'

// 倒數計時器設定頁（單機版）：選模式、填秒數，按「下一步」進工作畫面

const MODES: { id: TimerMode; label: string }[] = [
  { id: 'single', label: '單次倒數' },
  { id: 'turn', label: '每回合倒數' },
  { id: 'pool', label: '每人總時間' },
  { id: 'pool_byoyomi', label: '總時間＋讀秒' },
]

const HINTS: Record<TimerMode, string> = {
  single: '設一段時間，按開始倒數，可暫停與重設。',
  turn: '玩家輪流，每回合固定秒數，點大區塊結束回合、換下一位。',
  pool: '像圍棋鐘：每人各有一份總時間，輪到誰、誰的時間就在跑。',
  pool_byoyomi: '基本時間用完後，每手限時；超時扣一次讀秒。',
}

export default function TimerSetup({
  initial,
  nextLabel,
  onPrev,
  onNext,
}: {
  initial?: TimerConfig | null
  nextLabel: string
  onPrev: () => void
  onNext: (cfg: TimerConfig) => void
}) {
  const base = initial ?? DEFAULT_TIMER
  const [mode, setMode] = useState<TimerMode>(base.mode)
  const [singleMin, setSingleMin] = useState(String(Math.floor(base.singleSec / 60)))
  const [singleSec, setSingleSec] = useState(String(base.singleSec % 60))
  const [turnSec, setTurnSec] = useState(String(base.turnSec))
  const [poolMin, setPoolMin] = useState(String(Math.round(base.poolSec / 60)))
  const [byoSec, setByoSec] = useState(String(base.byoSec))
  const [periods, setPeriods] = useState(String(base.periods))
  const [error, setError] = useState('')

  function next() {
    const sm = Number(singleMin)
    const ss = Number(singleSec)
    const t = Number(turnSec)
    const pm = Number(poolMin)
    const b = Number(byoSec)
    const pe = Number(periods)
    if (mode === 'single') {
      if (!Number.isInteger(sm) || !Number.isInteger(ss) || sm < 0 || sm > 180 || ss < 0 || ss > 59 || sm * 60 + ss < 1) {
        return setError('請填 1 秒～180 分鐘（秒請填 0～59）。')
      }
    }
    if (mode === 'turn' && (!Number.isInteger(t) || t < 5 || t > 3600)) return setError('每回合秒數請填 5～3600。')
    if ((mode === 'pool' || mode === 'pool_byoyomi') && (!Number.isInteger(pm) || pm < 1 || pm > 240)) {
      return setError('總時間請填 1～240 分鐘。')
    }
    if (mode === 'pool_byoyomi') {
      if (!Number.isInteger(b) || b < 5 || b > 300) return setError('讀秒請填 5～300 秒。')
      if (!Number.isInteger(pe) || pe < 0 || pe > 10) return setError('讀秒次數請填 0～10。')
    }
    setError('')
    onNext({
      mode,
      singleSec: Number.isInteger(sm) && Number.isInteger(ss) ? sm * 60 + ss : base.singleSec,
      turnSec: Number.isInteger(t) ? t : base.turnSec,
      poolSec: Number.isInteger(pm) ? pm * 60 : base.poolSec,
      byoSec: Number.isInteger(b) ? b : base.byoSec,
      periods: Number.isInteger(pe) ? pe : base.periods,
    })
  }

  return (
    <div className="tt-root tt-setup">
      <div className="tt-modes">
        {MODES.map((m) => (
          <button key={m.id} type="button" className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="tt-muted">{HINTS[mode]}</p>

      {mode === 'single' && (
        <>
          <div className="tt-field">
            <span>分鐘</span>
            <input inputMode="numeric" value={singleMin} onChange={(e) => setSingleMin(e.target.value)} />
          </div>
          <div className="tt-field">
            <span>秒</span>
            <input inputMode="numeric" value={singleSec} onChange={(e) => setSingleSec(e.target.value)} />
          </div>
        </>
      )}
      {mode === 'turn' && (
        <div className="tt-field">
          <span>每回合（秒）</span>
          <input inputMode="numeric" value={turnSec} onChange={(e) => setTurnSec(e.target.value)} />
        </div>
      )}
      {(mode === 'pool' || mode === 'pool_byoyomi') && (
        <div className="tt-field">
          <span>每人總時間（分鐘）</span>
          <input inputMode="numeric" value={poolMin} onChange={(e) => setPoolMin(e.target.value)} />
        </div>
      )}
      {mode === 'pool_byoyomi' && (
        <>
          <div className="tt-field">
            <span>讀秒（每手秒數）</span>
            <input inputMode="numeric" value={byoSec} onChange={(e) => setByoSec(e.target.value)} />
          </div>
          <div className="tt-field">
            <span>讀秒次數</span>
            <input inputMode="numeric" value={periods} onChange={(e) => setPeriods(e.target.value)} />
          </div>
        </>
      )}

      {error && <p className="tt-error">{error}</p>}

      <div className="tw-navbar">
        <button type="button" className="gt-secondary" onClick={onPrev}>
          ‹ 上一步
        </button>
        <button type="button" className="gt-primary" onClick={next}>
          {nextLabel}
        </button>
      </div>
    </div>
  )
}
