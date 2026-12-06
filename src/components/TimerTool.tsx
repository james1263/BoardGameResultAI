import { useEffect, useRef, useState } from 'react'
import type { TimerConfig } from '../lib/toolWorkspace'
import '../styles/timer-tool.css'

// 倒數計時器（單機版）：不寫資料庫、不同步。
// 倒數用本地時鐘算（記下開始時間），切到背景再回來也準；暫停＝時間凍結，結束回合＝結算他用掉的時間、換下一位。

type Remain = { pool: number; periods: number }

function fmt(sec: number): string {
  const s = Math.max(0, Math.ceil(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function TimerTool({
  config,
  names,
  order,
  onTurn,
}: {
  config: TimerConfig
  names: string[]
  // 輪替順序（玩家索引排列，預設照玩家 1、2、3…）；長度對不上人數就退回預設
  order?: number[]
  // 輪到的玩家換人時回報（上方玩家小卡跟著標示、放大）
  onTurn?: (index: number) => void
}) {
  const multi = config.mode !== 'single'
  const fresh = (): Remain => ({ pool: config.poolSec, periods: config.periods })
  const [running, setRunning] = useState(false)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [carry, setCarry] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [idx, setIdx] = useState(0)
  const [remain, setRemain] = useState<Remain[]>(() => names.map(fresh))
  const buzzKey = useRef('')

  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [running, startedAt])

  const count = Math.max(1, names.length)
  const valid = !!order && order.length === count && [...order].sort((a, b) => a - b).every((v, i) => v === i)
  const ord = valid ? (order as number[]) : names.map((_, i) => i)
  const pos = idx % count
  const cur = ord[pos] ?? 0
  useEffect(() => {
    if (multi) onTurn?.(cur)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur, multi])
  const el = carry + (running && startedAt !== null ? Math.max(0, (now - startedAt) / 1000) : 0)
  const entry = (i: number): Remain => remain[i] ?? fresh()

  // 目前輪到的人（單次倒數就是整個計時器）
  let left: number
  let note = ''
  const e = entry(cur)
  if (config.mode === 'single') {
    left = config.singleSec - el
    if (left <= 0) note = '時間到'
  } else if (config.mode === 'turn') {
    left = config.turnSec - el
    if (left <= 0) note = '時間到'
  } else if (config.mode === 'pool') {
    left = e.pool - el
    note = left <= 0 ? '總時間用完' : ''
  } else if (e.pool > 0) {
    left = e.pool - el
    note = left <= 0 ? '基本時間用完，下一手進入讀秒' : '基本時間'
  } else {
    left = config.byoSec - el
    note = left <= 0 ? (e.periods > 0 ? '超時，結束回合會扣 1 次讀秒' : '讀秒用完') : `讀秒，剩 ${e.periods} 次`
  }
  const over = left <= 0
  const warn = !over && left <= 10 && running

  // 時間到：震動一次（iPhone 不支援，只有畫面變紅）
  useEffect(() => {
    if (!running || !over) return
    const key = `${cur}-${startedAt}`
    if (buzzKey.current === key) return
    buzzKey.current = key
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate([300, 100, 300])
  }, [running, over, cur, startedAt])

  function start() {
    setNow(Date.now())
    setStartedAt(Date.now())
    setRunning(true)
  }

  function pause() {
    setCarry(el)
    setStartedAt(null)
    setRunning(false)
  }

  function reset() {
    setRunning(false)
    setStartedAt(null)
    setCarry(0)
    setIdx(0)
    setRemain(names.map(fresh))
  }

  function nextTurn() {
    const used = el
    setRemain((list) => {
      const out = names.map((_, i) => list[i] ?? fresh())
      const c = out[cur]
      if (c) {
        if (config.mode === 'pool') out[cur] = { ...c, pool: Math.max(0, c.pool - used) }
        else if (config.mode === 'pool_byoyomi') {
          if (c.pool > 0) out[cur] = { ...c, pool: Math.max(0, c.pool - used) }
          else if (used > config.byoSec) out[cur] = { ...c, periods: Math.max(0, c.periods - 1) }
        }
      }
      return out
    })
    setIdx((pos + 1) % count)
    setCarry(0)
    if (running) setStartedAt(Date.now())
  }

  const goClock = multi && running

  return (
    <div className="tt-root">
      <div
        className={`tt-clock${over ? ' over' : warn ? ' warn' : ''}${goClock ? ' go' : ''}`}
        role={goClock ? 'button' : undefined}
        tabIndex={goClock ? 0 : undefined}
        onClick={goClock ? nextTurn : undefined}
      >
        {multi && <p className="tt-who">輪到：{names[cur] ?? `玩家${cur + 1}`}</p>}
        <p className="tt-time">{over ? '0:00' : fmt(left)}</p>
        <p className="tt-note">{running || over ? note : multi ? '暫停中，按「開始」繼續' : '按「開始」倒數'}</p>
        {goClock && <p className="tt-note tt-gohint">點一下這塊＝結束回合</p>}
      </div>

      <div className="tt-actions">
        {running ? (
          <>
            <button type="button" onClick={pause}>
              暫停
            </button>
            {multi && (
              <button type="button" className="tt-main" onClick={nextTurn}>
                結束回合
              </button>
            )}
          </>
        ) : (
          <>
            <button type="button" onClick={reset}>
              重設
            </button>
            <button type="button" className="tt-main" onClick={start}>
              開始
            </button>
          </>
        )}
      </div>

      {multi && (
        <ul className="tt-list">
          {ord.map((i, k) => {
            const name = names[i] ?? ''
            const isCur = i === cur
            const r = entry(i)
            let val = ''
            if (isCur) val = config.mode === 'turn' ? '' : over ? '0:00' : fmt(left)
            else if (config.mode === 'pool') val = fmt(r.pool)
            else if (config.mode === 'pool_byoyomi') val = r.pool > 0 ? fmt(r.pool) : `讀秒 ${r.periods} 次`
            return (
              <li key={i} className={isCur ? 'cur' : ''}>
                <span className="tt-n">{k + 1}</span>
                <span className="tt-name">{name}</span>
                <span className="tt-val">{val}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
