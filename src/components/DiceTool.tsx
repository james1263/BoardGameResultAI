import { useEffect, useRef, useState } from 'react'
import { diceSummaryText, rollGroup, summarize } from '../lib/gameTable'
import { type DiceConfig } from '../lib/toolWorkspace'
import { MAX_DICE, type DiceGroup } from '../lib/gameTable'

const DICE_KEY = 'boardgame-dice-settings'
const ROLL_MS = 2000
// 搖晃靈敏度：數字越小越容易觸發（太敏感就調大，例如 20）
const SHAKE_DELTA = 16

export function clampInt(value: unknown, lo: number, hi: number, fallback: number) {
  const n = typeof value === 'number' ? Math.round(value) : NaN
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback
}

export function loadDice() {
  try {
    const raw = localStorage.getItem(DICE_KEY)
    if (raw) {
      const p = JSON.parse(raw) as { count?: unknown; sides?: unknown }
      return {
        count: clampInt(p.count, 1, 10, 2),
        sides: clampInt(p.sides, 3, 20, 6),
      }
    }
  } catch {
    // 讀不到就用預設
  }
  return { count: 2, sides: 6 }
}

function randInt(sides: number) {
  return Math.floor(Math.random() * sides) + 1
}

function SingleDice({
  config,
  history,
  onRecord,
}: {
  config: DiceConfig
  history: string[]
  onRecord: (text: string) => void
}) {
  const custom = config.group
  const [count, setCount] = useState(custom ? custom.count : config.count)
  const [sides, setSides] = useState(config.sides)
  const [values, setValues] = useState<Array<number | string>>([])
  const [rolling, setRolling] = useState(false)
  const [locked, setLocked] = useState(false)
  const [shakeOn, setShakeOn] = useState(false)
  // 搖晃投完先鎖定、按 OK 才能再搖（防誤搖），不再提供開關
  const needOk = true
  const [shakeMsg, setShakeMsg] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [canShake] = useState(
    () =>
      typeof window !== 'undefined' &&
      'DeviceMotionEvent' in window &&
      window.matchMedia('(pointer: coarse)').matches,
  )
  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)
  const rollRef = useRef<(source: 'tap' | 'shake') => void>(() => undefined)

  function clearTimers() {
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    intervalRef.current = null
    timeoutRef.current = null
  }

  useEffect(() => clearTimers, [])

  function changeSettings(nextCount: number, nextSides: number) {
    setCount(nextCount)
    setSides(nextSides)
    setValues([])
    setLocked(false)
    try {
      localStorage.setItem(
        DICE_KEY,
        JSON.stringify({ count: nextCount, sides: nextSides }),
      )
    } catch {
      // 存不了就算了
    }
  }

  function roll(source: 'tap' | 'shake') {
    if (rolling) return
    if (source === 'shake' && locked) return
    clearTimers()
    setRolling(true)
    setLocked(false)
    const n = count
    const s = sides
    // 自訂骰面：從骰面袋抽；一般骰：1 到面數
    const draw = (): Array<number | string> =>
      custom ? rollGroup({ ...custom, count: n }) : Array.from({ length: n }, () => randInt(s))
    // 數字結果從小排到大；自訂骰面照抽出的順序
    const finalValues = custom
      ? draw()
      : (draw() as number[]).sort((x, y) => x - y)
    intervalRef.current = window.setInterval(() => {
      setValues(draw())
    }, 80)
    timeoutRef.current = window.setTimeout(() => {
      clearTimers()
      setValues(finalValues)
      setRolling(false)
      if (custom) {
        onRecord(`${custom.name || '自訂骰'}：${summarize(finalValues.map(String))}`)
      } else {
        const nums = finalValues as number[]
        const sum = nums.reduce((x, y) => x + y, 0)
        onRecord(n === 1 ? `1d${s}：${nums[0] ?? ''}` : `${n}d${s}：${nums.join(' + ')} = ${sum}`)
      }
      if (source === 'shake' && needOk) setLocked(true)
    }, ROLL_MS)
  }

  useEffect(() => {
    rollRef.current = roll
  })

  useEffect(() => {
    if (!shakeOn) return
    let last = 0
    let lastTime = 0
    function onMotion(event: DeviceMotionEvent) {
      const a = event.accelerationIncludingGravity
      if (!a) return
      const mag = Math.sqrt((a.x ?? 0) ** 2 + (a.y ?? 0) ** 2 + (a.z ?? 0) ** 2)
      const now = Date.now()
      if (last && Math.abs(mag - last) > SHAKE_DELTA && now - lastTime > 1200) {
        lastTime = now
        rollRef.current('shake')
      }
      last = mag
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [shakeOn])

  async function toggleShake(on: boolean) {
    setShakeMsg('')
    if (!on) {
      setShakeOn(false)
      setLocked(false)
      return
    }
    const dm = (
      window as unknown as {
        DeviceMotionEvent?: { requestPermission?: () => Promise<string> }
      }
    ).DeviceMotionEvent
    try {
      if (dm && typeof dm.requestPermission === 'function') {
        const result = await dm.requestPermission()
        if (result !== 'granted') {
          setShakeMsg('沒有取得動作感應的權限，無法使用搖晃。')
          return
        }
      }
      setShakeOn(true)
    } catch {
      setShakeMsg('這個瀏覽器無法使用搖晃。')
    }
  }

  const shown = Array.from({ length: count }, (_, i) => values[i] ?? 0)
  const numeric = values.filter((v): v is number => typeof v === 'number')
  const total = numeric.reduce((a, b) => a + b, 0)
  const done = values.length === count && !rolling
  // 每個點數各出現幾顆（1 到面數）
  const faceCounts = Array.from(
    { length: sides },
    (_, i) => numeric.filter((v) => v === i + 1).length,
  )

  return (
    <div className="gt-dice">
      {custom ? (
        <div className="gt-settings">
          <span className="gt-formula">
            {custom.name ? `${custom.name}・` : ''}
            {count} 顆
          </span>
          <span className="gt-hint">骰面：{diceSummaryText(custom)}</span>
        </div>
      ) : (
      <div className="gt-settings">
        <span className="gt-field">
          <span>骰子數</span>
          <select
            className="gt-input"
            value={count}
            disabled={rolling}
            onChange={(event) => changeSettings(Number(event.target.value), sides)}
          >
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n} 顆
              </option>
            ))}
          </select>
        </span>
        <span className="gt-field">
          <span>面數</span>
          <select
            className="gt-input"
            value={sides}
            disabled={rolling}
            onChange={(event) => changeSettings(count, Number(event.target.value))}
          >
            {Array.from({ length: 18 }, (_, i) => i + 3).map((n) => (
              <option key={n} value={n}>
                d{n}
              </option>
            ))}
          </select>
        </span>
        <span className="gt-formula">
          {count}d{sides}
        </span>
      </div>
      )}

      <button
        type="button"
        className="gt-dice-area"
        aria-label="投骰"
        disabled={rolling}
        onClick={() => roll('tap')}
      >
        <span className="gt-dice-row">
          {shown.map((value, i) => (
            <span
              key={i}
              className={`gt-die${rolling ? ' rolling' : ''}`}
              style={{ animationDelay: `${(i % 5) * 0.06}s` }}
            >
              {value === 0 ? '?' : value}
            </span>
          ))}
        </span>
        <span className="gt-dice-tip">
          {rolling
            ? '骰子滾動中…'
            : done
              ? custom
                ? summarize(values.map(String))
                : count > 1
                  ? `合計 ${total}`
                  : ''
              : '點一下投骰'}
        </span>
      </button>

      {done && !custom && (
        <div className="gt-counts">
          <div className="gt-counts-title">各點數出現幾顆</div>
          <div className="gt-counts-grid">
            {faceCounts.map((n, i) => (
              <span key={i} className={`gt-count${n > 0 ? ' has' : ''}`}>
                <span className="gt-count-face">{i + 1}</span>
                <span className="gt-count-n">{n}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {locked && (
        <div className="gt-lock">
          <span>已鎖定，按 OK 之後才能再搖。</span>
          <button type="button" className="gt-ok" onClick={() => setLocked(false)}>
            OK
          </button>
        </div>
      )}

      {canShake && (
        <div className="gt-options">
          <label className="gt-check">
            <input
              type="checkbox"
              checked={shakeOn}
              onChange={(event) => void toggleShake(event.target.checked)}
            />
            <span>搖晃手機投骰</span>
          </label>
          {shakeMsg && <p className="gt-msg">{shakeMsg}</p>}
        </div>
      )}

      <div className="gt-history">
        {showHistory && (
          <div className="gt-history-panel">
            {history.length === 0 ? (
              <p>還沒有紀錄</p>
            ) : (
              <ol>
                {history.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ol>
            )}
          </div>
        )}
        <button
          type="button"
          className="gt-history-btn"
          aria-expanded={showHistory}
          onClick={() => setShowHistory((v) => !v)}
        >
          🕘 最近 5 次
        </button>
      </div>
    </div>
  )
}

const NUM_RE = /^-?\d+(\.\d+)?$/

function labelOf(g: DiceGroup): string {
  if (g.name.trim()) return g.name.trim()
  return g.faces.every((f) => NUM_RE.test(f.label) && f.qty === 1) ? `d${g.faces.length}` : '自訂骰'
}

// 同類型排在一起：數字由小到大；文字／符號照骰面順序
function sortResults(g: DiceGroup, list: string[]): string[] {
  if (list.every((x) => NUM_RE.test(x))) return [...list].sort((a, b) => Number(a) - Number(b))
  const order = g.faces.map((f) => f.label)
  return [...list].sort((a, b) => order.indexOf(a) - order.indexOf(b))
}

// 多組骰子：每組各自的顆數與骰面，一次擲完；結果分組顯示，數字骰顯示每組合計與全部合計
function MultiDice({
  config,
  history,
  onRecord,
}: {
  config: DiceConfig
  history: string[]
  onRecord: (text: string) => void
}) {
  const groups = config.groups ?? []
  const [res, setRes] = useState<Record<string, string[]>>({})
  const [rolling, setRolling] = useState(false)
  const [done, setDone] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  // 每組這次要擲幾顆（A 骰幾顆、B 骰幾顆）：預設是設定時的顆數，擲之前可以用 − ＋ 調整
  const [counts, setCounts] = useState<Record<string, number>>({})
  const countOf = (g: DiceGroup) => counts[g.id] ?? g.count
  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)

  function clearTimers() {
    if (intervalRef.current !== null) window.clearInterval(intervalRef.current)
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current)
    intervalRef.current = null
    timeoutRef.current = null
  }
  useEffect(() => clearTimers, [])

  function setCount(g: DiceGroup, next: number) {
    if (rolling) return
    setCounts((cur) => ({ ...cur, [g.id]: Math.max(0, Math.min(MAX_DICE, next)) }))
    setRes({})
    setDone(false)
  }

  const draw = () =>
    Object.fromEntries(groups.map((g) => [g.id, rollGroup({ ...g, count: countOf(g) })])) as Record<string, string[]>

  function roll() {
    if (rolling) return
    if (groups.every((g) => countOf(g) === 0)) return
    clearTimers()
    setRolling(true)
    setDone(false)
    intervalRef.current = window.setInterval(() => setRes(draw()), 80)
    timeoutRef.current = window.setTimeout(() => {
      clearTimers()
      const raw = draw()
      const final = Object.fromEntries(groups.map((g) => [g.id, sortResults(g, raw[g.id] ?? [])])) as Record<string, string[]>
      setRes(final)
      setRolling(false)
      setDone(true)
      onRecord(
        groups
          .filter((g) => countOf(g) > 0)
          .map((g) => `${labelOf(g)}：${summarize(final[g.id] ?? [])}`)
          .join('；'),
      )
    }, ROLL_MS)
  }

  const allNumeric = groups.every((g) => (res[g.id] ?? []).every((x) => NUM_RE.test(x)))
  const grandTotal = groups.reduce((s, g) => s + (res[g.id] ?? []).reduce((a, x) => a + Number(x), 0), 0)
  const anyNumeric = groups.some((g) => g.faces.every((f) => NUM_RE.test(f.label)))

  return (
    <div className="gt-dice">
      <div className="gt-settings">
        <span className="gt-formula">{groups.length} 組骰子</span>
      </div>
      <ul style={{ listStyle: 'none', margin: '0 0 8px', padding: 0, display: 'grid', gap: 6 }}>
        {groups.map((g) => (
          <li key={g.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span>{labelOf(g)}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="gt-secondary"
                aria-label={`${labelOf(g)}少一顆`}
                disabled={rolling || countOf(g) <= 0}
                onClick={() => setCount(g, countOf(g) - 1)}
              >
                −
              </button>
              <b aria-label={`${labelOf(g)}顆數`}>{countOf(g)} 顆</b>
              <button
                type="button"
                className="gt-secondary"
                aria-label={`${labelOf(g)}多一顆`}
                disabled={rolling || countOf(g) >= MAX_DICE}
                onClick={() => setCount(g, countOf(g) + 1)}
              >
                ＋
              </button>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="gt-dice-area" aria-label="投骰" disabled={rolling} onClick={roll}>
        {groups.filter((g) => countOf(g) > 0).map((g) => {
          const list = res[g.id] ?? []
          return (
            <span key={g.id} style={{ display: 'block', marginBottom: 6 }}>
              <span className="gt-hint" style={{ display: 'block' }}>
                {labelOf(g)} × {countOf(g)}
              </span>
              <span className="gt-dice-row" style={{ flexWrap: 'wrap' }}>
                {Array.from({ length: countOf(g) }, (_, i) => (
                  <span key={i} className={`gt-die${rolling ? ' rolling' : ''}`} style={{ animationDelay: `${(i % 5) * 0.06}s` }}>
                    {list[i] ?? '?'}
                  </span>
                ))}
              </span>
            </span>
          )
        })}
        <span className="gt-dice-tip">
          {rolling ? '骰子滾動中…' : done ? (anyNumeric && allNumeric ? `全部合計 ${grandTotal}` : '') : '點一下投骰'}
        </span>
      </button>

      {done && (
        <div className="gt-counts">
          <div className="gt-counts-title">各組結果</div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>
            {groups.filter((g) => countOf(g) > 0).map((g) => (
              <li key={g.id}>
                <b>{labelOf(g)}</b>：{summarize(res[g.id] ?? [])}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="gt-history">
        {showHistory && (
          <div className="gt-history-panel">
            {history.length === 0 ? (
              <p>還沒有紀錄</p>
            ) : (
              <ol>
                {history.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ol>
            )}
          </div>
        )}
        <button type="button" className="gt-history-btn" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
          🕘 最近 5 次
        </button>
      </div>
    </div>
  )
}

export default function DiceTool(props: {
  config: DiceConfig
  history: string[]
  onRecord: (text: string) => void
}) {
  return props.config.groups && props.config.groups.length > 0 ? <MultiDice {...props} /> : <SingleDice {...props} />
}
