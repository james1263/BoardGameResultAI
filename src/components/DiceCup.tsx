import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import '../styles/dice-cup.css'

// 骰盅（小工具與聚會房間共用）
// 流程：idle（骰子懸浮在半空，像卡包）→ shaking（盅蓋下來、骰子在盅裡碰撞）→ covered（點一下才開，選用）
//       → reveal（盅還蓋著；骰到最大點時放金光，點一下可跳過）→ open（掀盅、排好顯示結果）
// 骰子與骰盅的動畫一律播放，不理會「減少動態效果」（使用者決定 2026-12-09）
export type CupDie = {
  sides: number
  pool: string[] // 搖動中隨機顯示的面
  result: string | null // 開盅後的結果
}
export type CupPhase = 'idle' | 'shaking' | 'covered' | 'reveal' | 'open'
export type CupMode = 'auto' | 'tap' | 'instant'

const MODE_KEY = 'boardgame-dice-open-mode'
const SHAKE_MS = 1600
const GLOW_MS = 1700
const MAX_SHOWN = 50
const W = 300
const H = 220
const NUM = /^-?\d+(\.\d+)?$/

function loadMode(): CupMode {
  try {
    const v = localStorage.getItem(MODE_KEY)
    if (v === 'tap' || v === 'instant') return v
  } catch {
    // 讀不到就用預設
  }
  return 'auto'
}

// commit：真正決定／送出結果的動作。「點一下打開」時要等開盅才執行，別人才不會先看到
export function useDiceCup() {
  const [mode, setModeState] = useState<CupMode>(loadMode)
  const [phase, setPhase] = useState<CupPhase>('idle')
  const timer = useRef<number | null>(null)
  const pending = useRef<(() => void) | null>(null)
  // 延後送出：結果本機先決定、先顯示；要寫進房間的動作等金光播完（掀盅那一刻）才執行，同桌的人才不會比擲骰的人早看到
  const later = useRef<(() => void) | null>(null)

  function clear() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])

  function open() {
    const run = pending.current
    if (!run) return
    pending.current = null
    run()
    // 一鍵出結果直接掀盅；其餘先進 reveal，盅還蓋著，最大點時在這裡放金光
    setPhase(mode === 'instant' ? 'open' : 'reveal')
  }

  // reveal 結束（金光播完、被點掉，或沒有最大點）→ 掀盅
  const finish = useCallback(() => {
    const fn = later.current
    later.current = null
    setPhase((p) => (p === 'reveal' ? 'open' : p))
    fn?.()
  }, [])

  // 一鍵出結果沒有金光，直接執行；其餘存起來等 finish
  function defer(fn: () => void) {
    if (mode === 'instant') fn()
    else later.current = fn
  }

  function start(commit: () => void) {
    clear()
    later.current = null
    pending.current = commit
    if (mode === 'instant') {
      open()
      return
    }
    setPhase('shaking')
    timer.current = window.setTimeout(() => {
      timer.current = null
      if (mode === 'tap') setPhase('covered')
      else open()
    }, SHAKE_MS)
  }

  function reset() {
    clear()
    pending.current = null
    later.current = null
    setPhase('idle')
  }

  function setMode(next: CupMode) {
    setModeState(next)
    try {
      localStorage.setItem(MODE_KEY, next)
    } catch {
      // 存不了就算了
    }
  }

  return {
    mode,
    setMode,
    phase,
    start,
    defer,
    open,
    finish,
    reset,
    busy: phase === 'shaking' || phase === 'covered' || phase === 'reveal',
  }
}

// ---- 搖晃手機擲骰（聚會房間骰子分頁用；單機小工具 DiceTool 有自己的一份）----
const SHAKE_KEY = 'boardgame-dice-shake'
// 搖晃靈敏度：數字越小越容易觸發（太敏感就調大，例如 20）
const SHAKE_DELTA = 16
const SHAKE_GAP_MS = 1400

type MotionApi = { requestPermission?: () => Promise<string> }
function motionApi(): MotionApi | undefined {
  return (window as unknown as { DeviceMotionEvent?: MotionApi }).DeviceMotionEvent
}
function shakeSupported() {
  return (
    typeof window !== 'undefined' &&
    'DeviceMotionEvent' in window &&
    window.matchMedia('(pointer: coarse)').matches
  )
}
function saveShakePref(on: boolean) {
  try {
    localStorage.setItem(SHAKE_KEY, on ? '1' : '0')
  } catch {
    // 存不了就算了
  }
}

export type ShakeRoll = {
  supported: boolean
  on: boolean
  msg: string
  toggle: (next: boolean) => Promise<void>
}

// iPhone 要在「點一下」的當下取得動作感應權限，所以一定要有勾選框；Android 不用授權，上次開過會自動開
export function useShakeRoll(onShake: () => void): ShakeRoll {
  const [supported] = useState(shakeSupported)
  const [on, setOn] = useState(() => {
    if (!shakeSupported()) return false
    if (typeof motionApi()?.requestPermission === 'function') return false
    try {
      return localStorage.getItem(SHAKE_KEY) === '1'
    } catch {
      return false
    }
  })
  const [msg, setMsg] = useState('')
  const cb = useRef(onShake)
  cb.current = onShake

  useEffect(() => {
    if (!on) return
    let last = 0
    let lastTime = 0
    function onMotion(event: DeviceMotionEvent) {
      const a = event.accelerationIncludingGravity
      if (!a) return
      const mag = Math.sqrt((a.x ?? 0) ** 2 + (a.y ?? 0) ** 2 + (a.z ?? 0) ** 2)
      const now = Date.now()
      if (last && Math.abs(mag - last) > SHAKE_DELTA && now - lastTime > SHAKE_GAP_MS) {
        lastTime = now
        cb.current()
      }
      last = mag
    }
    window.addEventListener('devicemotion', onMotion)
    return () => window.removeEventListener('devicemotion', onMotion)
  }, [on])

  async function toggle(next: boolean) {
    setMsg('')
    if (!next) {
      setOn(false)
      saveShakePref(false)
      return
    }
    try {
      const api = motionApi()
      if (api && typeof api.requestPermission === 'function') {
        const result = await api.requestPermission()
        if (result !== 'granted') {
          setMsg('沒有取得動作感應的權限，無法使用搖晃。')
          return
        }
      }
      setOn(true)
      saveShakePref(true)
    } catch {
      setMsg('這個瀏覽器無法使用搖晃。')
    }
  }

  return { supported, on, msg, toggle }
}

export function ShakeToggle({ shake, disabled }: { shake: ShakeRoll; disabled?: boolean }) {
  if (!shake.supported) return null
  return (
    <div className="dc-shake">
      <label>
        <input
          type="checkbox"
          checked={shake.on}
          disabled={disabled}
          onChange={(event) => void shake.toggle(event.target.checked)}
        />
        <span>搖晃手機投骰</span>
      </label>
      {shake.msg && <p>{shake.msg}</p>}
    </div>
  )
}

type Body = { x: number; y: number; vx: number; vy: number; a: number; va: number }

function sizeFor(n: number) {
  return n <= 6 ? 48 : n <= 12 ? 40 : n <= 24 ? 34 : 26
}

// 排好的位置：置中的格子
function rest(i: number, n: number, size: number): { x: number; y: number } {
  const gap = 8
  const cols = Math.min(n, Math.floor((W - 16) / (size + gap)))
  const rows = Math.ceil(n / cols)
  const row = Math.floor(i / cols)
  const inRow = row === rows - 1 ? n - cols * (rows - 1) : cols
  const left = (W - inRow * (size + gap) + gap) / 2
  const top = (H - rows * (size + gap) + gap) / 2 + 10
  return { x: left + (i % cols) * (size + gap), y: top + row * (size + gap) }
}

// 這顆骰到了它能骰出的最大數字（只看數字骰面；文字骰面、只有一種點數的骰子不算）
function isTop(d: CupDie): boolean {
  if (d.result === null || !NUM.test(d.result) || !d.pool.every((p) => NUM.test(p))) return false
  const nums = d.pool.map(Number)
  const max = Math.max(...nums)
  return max !== Math.min(...nums) && Number(d.result) === max
}

const PIPS: Record<string, number[]> = {
  '1': [4],
  '2': [0, 8],
  '3': [0, 4, 8],
  '4': [0, 2, 6, 8],
  '5': [0, 2, 4, 6, 8],
  '6': [0, 2, 3, 5, 6, 8],
}

// 金光的火花：往四周散開的位置先算好
const SPARKS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2
  const r = 90 + (i % 4) * 25
  return { tx: Math.round(Math.cos(a) * r), ty: Math.round(Math.sin(a) * r * 0.7), d: (i % 6) * 0.07 }
})
// 懸浮時背景閃爍的星星
const STARS = [
  { l: 8, t: 14, d: 0 },
  { l: 88, t: 22, d: 0.7 },
  { l: 20, t: 78, d: 1.3 },
  { l: 78, t: 72, d: 0.4 },
  { l: 50, t: 8, d: 1.8 },
  { l: 94, t: 52, d: 1.1 },
  { l: 4, t: 48, d: 2.2 },
]

function Face({ sides, label }: { sides: number; label: string }) {
  const pips = sides === 6 ? PIPS[label] : undefined
  if (pips) {
    return (
      <span className="dc-pips">
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} className={pips.includes(i) ? 'on' : ''} />
        ))}
      </span>
    )
  }
  return <span className="dc-label">{label}</span>
}

export default function DiceCup({
  dice,
  phase,
  onTap,
  onDone,
  disabled,
}: {
  dice: CupDie[]
  phase: CupPhase
  onTap: () => void
  // reveal 結束時呼叫（傳 useDiceCup 的 finish）
  onDone: () => void
  disabled?: boolean
}) {
  const shown = dice.slice(0, MAX_SHOWN)
  const n = shown.length
  const size = sizeFor(n)
  const els = useRef<(HTMLSpanElement | null)[]>([])
  const [faces, setFaces] = useState<string[]>([])
  const diceRef = useRef(shown)
  diceRef.current = shown
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  // 金光等級：有骰到最大點＝金；2 顆以上全部都是最大點＝彩虹
  const tops = shown.filter(isTop).length
  const tier: 'gold' | 'all' | null = tops === 0 ? null : tops === n && n >= 2 ? 'all' : 'gold'
  const known = shown.some((d) => d.result !== null)
  const glowTier = phase === 'reveal' && known ? tier : null
  const resultKey = shown.map((d) => d.result ?? '').join('|')

  // reveal：沒有最大點立刻掀盅；有就放金光 GLOW_MS 後掀盅；結果還沒送到就最多等 0.7 秒
  useEffect(() => {
    if (phase !== 'reveal') return
    const ms = !known ? 700 : tier ? GLOW_MS : 0
    const t = window.setTimeout(() => doneRef.current(), ms)
    return () => window.clearTimeout(t)
  }, [phase, tier, known, resultKey])

  useEffect(() => {
    if (phase !== 'shaking') return
    const rnd = (a: number) => (Math.random() - 0.5) * a
    const pickFace = (i: number) => {
      const pool = diceRef.current[i]?.pool ?? []
      return pool[Math.floor(Math.random() * pool.length)] ?? '?'
    }
    const maxX = W - size
    const maxY = H - size
    const bodies: Body[] = diceRef.current.map(() => ({
      x: Math.random() * maxX,
      y: Math.random() * maxY,
      vx: rnd(900),
      vy: rnd(900),
      a: rnd(360),
      va: rnd(1400),
    }))
    setFaces(bodies.map((_, i) => pickFace(i)))
    let raf = 0
    let last = performance.now()
    let nextKick = last + 220
    function step(now: number) {
      const dt = Math.min(0.032, (now - last) / 1000)
      last = now
      // 每隔一小段時間「搖一下」，把沉到底的骰子甩起來
      const kick = now >= nextKick
      if (kick) nextKick = now + 220
      const changed: number[] = []
      bodies.forEach((b, i) => {
        if (kick) {
          b.vx += rnd(700)
          b.vy -= 250 + Math.random() * 450
          b.va += rnd(900)
        }
        b.vy += 1600 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.a += b.va * dt
        let hit = false
        if (b.x < 0 || b.x > maxX) {
          b.x = Math.max(0, Math.min(maxX, b.x))
          b.vx *= -0.75
          hit = true
        }
        if (b.y < 0 || b.y > maxY) {
          b.y = Math.max(0, Math.min(maxY, b.y))
          b.vy *= -0.7
          b.va *= 0.8
          hit = true
        }
        if (hit && Math.abs(b.vx) + Math.abs(b.vy) > 120) changed.push(i)
      })
      // 骰子互相碰撞：推開並交換速度
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const p = bodies[i]
          const q = bodies[j]
          const dx = q.x - p.x
          const dy = q.y - p.y
          const d = Math.hypot(dx, dy) || 1
          if (d >= size * 0.95) continue
          const push = (size * 0.95 - d) / 2
          p.x -= (dx / d) * push
          p.y -= (dy / d) * push
          q.x += (dx / d) * push
          q.y += (dy / d) * push
          ;[p.vx, q.vx] = [q.vx, p.vx]
          ;[p.vy, q.vy] = [q.vy, p.vy]
        }
      }
      bodies.forEach((b, i) => {
        const el = els.current[i]
        if (el) el.style.transform = `translate(${b.x}px, ${b.y}px) rotate(${b.a}deg)`
      })
      if (changed.length > 0) {
        setFaces((cur) => cur.map((f, i) => (changed.includes(i) ? pickFace(i) : f)))
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [phase, size, n])

  // 沒在搖的時候排整齊
  useEffect(() => {
    if (phase === 'shaking') return
    for (let i = 0; i < n; i++) {
      const el = els.current[i]
      const p = rest(i, n, size)
      if (el) el.style.transform = `translate(${p.x}px, ${p.y}px)`
    }
  }, [phase, n, size])

  const tip =
    phase === 'idle'
      ? '點一下，開始投骰'
      : phase === 'shaking'
        ? '骰子滾動中…'
        : phase === 'covered'
          ? '點一下開盅'
          : phase === 'reveal' && glowTier
            ? '點一下跳過'
            : ''

  return (
    <button
      type="button"
      className={`dc-root dc-${phase}${glowTier ? ` dc-glowing dc-glowing-${glowTier}` : ''}`}
      disabled={disabled || phase === 'shaking' || n === 0}
      aria-label={phase === 'covered' ? '開盅' : phase === 'reveal' ? '跳過特效' : '投骰'}
      onClick={() => {
        // 金光播放中點一下＝跳過，直接掀盅
        if (phase === 'reveal') doneRef.current()
        else onTap()
      }}
    >
      <span className="dc-stage" style={{ width: W, height: H }}>
        {phase === 'idle' &&
          n > 0 &&
          STARS.map((s, i) => (
            <i key={i} className="dc-star" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `${s.d}s` }} />
          ))}
        {shown.map((d, i) => (
          <span
            key={i}
            ref={(el) => {
              els.current[i] = el
            }}
            className={`dc-die${phase === 'open' && isTop(d) ? ' dc-top' : ''}`}
            style={{ width: size, height: size, fontSize: size * 0.42, '--i': i } as CSSProperties}
          >
            <span className="dc-shade" />
            <span className={`dc-body dc-s${[4, 8, 10, 12, 20].includes(d.sides) ? d.sides : 6}`}>
              <Face
                sides={d.sides}
                label={phase === 'open' ? (d.result ?? '?') : phase === 'idle' ? '?' : (faces[i] ?? '?')}
              />
            </span>
          </span>
        ))}
        <span className="dc-cup" aria-hidden="true">
          <span className="dc-knob" />
        </span>
        {glowTier && (
          <span className={`dc-fx dc-fx-${glowTier}`} aria-hidden="true">
            <span className="dc-fx-dark" />
            <span className="dc-fx-circle" />
            <span className="dc-fx-circle dc-fx-circle2" />
            <span className="dc-fx-pillar" />
            <span className="dc-fx-beam dc-fx-b1" />
            <span className="dc-fx-beam dc-fx-b2" />
            <span className="dc-fx-beam dc-fx-b3" />
            <span className="dc-fx-beam dc-fx-b4" />
            <span className="dc-fx-core" />
            <span className="dc-fx-ring" />
            {SPARKS.map((s, i) => (
              <i
                key={i}
                className="dc-spark"
                style={{ '--tx': `${s.tx}px`, '--ty': `${s.ty}px`, '--d': `${s.d}s` } as CSSProperties}
              />
            ))}
            <span className="dc-fx-flash" />
          </span>
        )}
      </span>
      <span className="dc-tip" role="status">
        {tip}
        {dice.length > MAX_SHOWN ? `（盅裡只畫 ${MAX_SHOWN} 顆）` : ''}
      </span>
    </button>
  )
}

export function CupModeSelect({
  mode,
  onChange,
  disabled,
}: {
  mode: CupMode
  onChange: (m: CupMode) => void
  disabled?: boolean
}) {
  return (
    <label className="dc-mode">
      <span>開盅方式</span>
      <select value={mode} disabled={disabled} onChange={(event) => onChange(event.target.value as CupMode)}>
        <option value="auto">搖完自動打開</option>
        <option value="tap">點一下才打開</option>
        <option value="instant">一鍵出結果（不搖）</option>
      </select>
    </label>
  )
}
