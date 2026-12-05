import { useEffect, useState } from 'react'
import { checkVip, saveWithGame } from '../lib/scoreSheet'
import { DEFAULT_TIMER, type TimerConfig, type TimerMode } from '../lib/toolWorkspace'
import '../styles/timer-tool.css'

// 倒數計時器設定頁（單機版）：選模式、填秒數，按「下一步」進工作畫面
// askSave＝按「下一步」後，VIP 會被問要不要儲存（可輸入名稱與自訂遊戲名稱、可分享），和骰子一樣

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
  askSave = false,
  onDirty,
  onPrev,
  onNext,
  gameBgg,
  gameName,
}: {
  initial?: TimerConfig | null
  nextLabel: string
  askSave?: boolean
  // 有沒有改過任何設定（工作區用來決定離開時要不要問）
  onDirty?: (dirty: boolean) => void
  onPrev: () => void
  // savedId：這次有儲存就是範本 id，沒儲存是 null
  onNext: (cfg: TimerConfig, savedId?: string | null) => void
  // 小工具選了遊戲：儲存直接綁這款遊戲（不用再填自訂遊戲名稱）
  gameBgg?: string | null
  gameName?: string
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
  const [asking, setAsking] = useState(false)
  const [pending, setPending] = useState<TimerConfig | null>(null)
  const [isVip, setIsVip] = useState(false)
  const [title, setTitle] = useState('')
  const [customName, setCustomName] = useState('')
  const [shareIt, setShareIt] = useState(false)
  const [busy, setBusy] = useState(false)

  const dirty =
    mode !== base.mode ||
    singleMin !== String(Math.floor(base.singleSec / 60)) ||
    singleSec !== String(base.singleSec % 60) ||
    turnSec !== String(base.turnSec) ||
    poolMin !== String(Math.round(base.poolSec / 60)) ||
    byoSec !== String(base.byoSec) ||
    periods !== String(base.periods)
  useEffect(() => {
    onDirty?.(dirty)
    return () => onDirty?.(false)
  }, [dirty, onDirty])

  useEffect(() => {
    if (!askSave) return
    let alive = true
    void checkVip().then((v) => {
      if (alive) setIsVip(v)
    })
    return () => {
      alive = false
    }
  }, [askSave])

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
    const cfg: TimerConfig = {
      mode,
      singleSec: Number.isInteger(sm) && Number.isInteger(ss) ? sm * 60 + ss : base.singleSec,
      turnSec: Number.isInteger(t) ? t : base.turnSec,
      poolSec: Number.isInteger(pm) ? pm * 60 : base.poolSec,
      byoSec: Number.isInteger(b) ? b : base.byoSec,
      periods: Number.isInteger(pe) ? pe : base.periods,
    }
    if (askSave && isVip) {
      setPending(cfg)
      setAsking(true)
      return
    }
    onNext(cfg, null)
  }

  async function persist() {
    if (!pending) return
    setBusy(true)
    setError('')
    const res = await saveWithGame({
      tpl: {
        id: null,
        title: title.trim() || '倒數計時',
        customName: gameBgg ? null : customName.trim().slice(0, 40) || null,
        bggName: null,
        isOfficial: false,
        isShared: shareIt,
        mine: true,
        rows: [],
        timerConfig: pending,
        tool: 'timer',
      },
      gameBgg: gameBgg ?? null,
      gameName: gameName ?? '',
      all: [],
      askBind: false,
      askShare: false,
    })
    setBusy(false)
    if (!res.tpl) {
      setError(res.message || '儲存失敗，請稍後再試。')
      return
    }
    onNext(pending, res.tpl.id)
  }

  return (
    <div className="tt-root tt-setup">
      <div className="tt-modes">
        {MODES.map((m) => (
          <button key={m.id} type="button" className={mode === m.id ? 'on' : ''} disabled={asking} onClick={() => setMode(m.id)}>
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

      {asking && pending && (
        <div className="ss-savebox">
          <p className="ss-section">要儲存這個計時器嗎？</p>
          <p className="gt-hint">
            {gameBgg
              ? `儲存後會成為「${gameName || gameBgg}」的歷史設定，下次可以從右上角的時鐘快速帶入。`
              : '儲存後，下次在小工具右上角的時鐘可以快速帶入（自訂名稱最多 5 份）。'}
          </p>
          <input
            className="gt-input"
            value={title}
            maxLength={40}
            placeholder="名稱（例：每回合 60 秒）"
            aria-label="名稱"
            onChange={(e) => setTitle(e.target.value)}
          />
          {!gameBgg && (
            <input
              className="gt-input"
              value={customName}
              maxLength={40}
              placeholder="遊戲名稱（選填）"
              aria-label="遊戲名稱"
              onChange={(e) => setCustomName(e.target.value)}
            />
          )}
          <label className="ss-share">
            <input type="checkbox" checked={shareIt} onChange={(e) => setShareIt(e.target.checked)} />
            分享給其他 VIP（不顯示你的名字）
          </label>
          <button type="button" className="gt-primary" disabled={busy} onClick={() => void persist()}>
            {busy ? '儲存中…' : `儲存並${nextLabel}`}
          </button>
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => onNext(pending, null)}>
            不儲存，{nextLabel}
          </button>
        </div>
      )}

      <div className="tw-navbar">
        <button type="button" className="gt-secondary" disabled={busy} onClick={() => (asking ? setAsking(false) : onPrev())}>
          ‹ 上一步
        </button>
        {!asking && (
          <button type="button" className="gt-primary" onClick={next}>
            {nextLabel}
          </button>
        )}
      </div>
    </div>
  )
}
