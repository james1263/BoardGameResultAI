import { useEffect, useState } from 'react'
import { checkVip, saveWithGame } from '../lib/scoreSheet'
import { useInnerBack, type BackStack } from '../lib/useInnerBack'
import SaveStep, { newSaveChoice, type SaveChoice } from './ToolSaveStep'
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
  backStack,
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
  // 標題列 ×／手機返回鍵：儲存提問只退一層，由這裡接手
  backStack?: BackStack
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
  // 是否儲存／是否分享：預設都「否」
  const [choice, setChoice] = useState<SaveChoice>(() => newSaveChoice())
  const [busy, setBusy] = useState(false)
  useInnerBack(backStack, asking, 2, () => {
    if (asking) {
      setAsking(false)
      return true
    }
    return false
  })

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
    // 沒有更動任何設定就不問要不要儲存
    if (askSave && isVip && dirty) {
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
        title: choice.title.trim() || '倒數計時',
        customName: gameBgg || choice.bggName ? null : choice.customName.trim().slice(0, 40) || null,
        bggName: gameBgg ? null : choice.bggName,
        isOfficial: false,
        isShared: choice.share,
        mine: true,
        rows: [],
        timerConfig: pending,
        tool: 'timer',
      },
      gameBgg: gameBgg ?? choice.bggName ?? null,
      gameName: gameName || choice.gameLabel,
      all: [],
      askBind: false,
      askShare: false,
    })
    setBusy(false)
    // 左右比較時選了「保留以前的」：不存，照這份設定直接使用
    if (res.skipped) {
      onNext(pending, null)
      return
    }
    if (!res.tpl) {
      setError(res.message || '儲存失敗，請稍後再試。')
      return
    }
    onNext(pending, res.tpl.id)
  }

  function confirmSave() {
    if (!pending) return
    if (choice.save && !choice.title.trim()) {
      setError('請先填名稱。')
      return
    }
    if (choice.save) void persist()
    else onNext(pending, null)
  }

  // 按「下一步」後的畫面：是否儲存、是否分享（各兩個選項，預設都是「否」）
  if (asking && pending) {
    return (
      <div className="tw-setup-body">
        <SaveStep
          what="計時器"
          gameBgg={gameBgg}
          gameName={gameName}
          value={choice}
          onChange={setChoice}
          namePlaceholder="名稱（例：每回合 60 秒）"
          msg={error}
        />
        <div className="tw-navbar">
          <button type="button" className="gt-secondary" disabled={busy} onClick={() => setAsking(false)}>
            ‹ 上一步
          </button>
          <button type="button" className="gt-primary" disabled={busy} onClick={confirmSave}>
            {busy ? '儲存中…' : nextLabel}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="tw-setup-body">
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
      </div>

      <div className="tw-navbar">
        <button type="button" className="gt-secondary" disabled={busy} onClick={onPrev}>
          ‹ 上一步
        </button>
        <button type="button" className="gt-primary" onClick={next}>
          {nextLabel}
        </button>
      </div>
    </div>
  )
}
