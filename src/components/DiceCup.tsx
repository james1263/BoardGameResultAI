import { useEffect, useRef, useState } from 'react'
import '../styles/dice-cup.css'

// 骰盅（小工具與聚會房間共用）：搖的時候骰子在透明盅裡碰撞滾動，開盅後排好顯示結果
export type CupDie = {
  sides: number
  pool: string[] // 搖動中隨機顯示的面
  result: string | null // 開盅後的結果
}
export type CupPhase = 'idle' | 'shaking' | 'covered' | 'open'
export type CupMode = 'auto' | 'tap' | 'instant'

const MODE_KEY = 'boardgame-dice-open-mode'
const SHAKE_MS = 1600
const MAX_SHOWN = 50
const W = 300
const H = 220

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

  function clear() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])

  function open() {
    const run = pending.current
    if (!run) return
    pending.current = null
    setPhase('open')
    run()
  }

  function start(commit: () => void) {
    clear()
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

  return { mode, setMode, phase, start, open, reset, busy: phase === 'shaking' || phase === 'covered' }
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

const PIPS: Record<string, number[]> = {
  '1': [4],
  '2': [0, 8],
  '3': [0, 4, 8],
  '4': [0, 2, 6, 8],
  '5': [0, 2, 4, 6, 8],
  '6': [0, 2, 3, 5, 6, 8],
}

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
  disabled,
}: {
  dice: CupDie[]
  phase: CupPhase
  onTap: () => void
  disabled?: boolean
}) {
  const shown = dice.slice(0, MAX_SHOWN)
  const n = shown.length
  const size = sizeFor(n)
  const els = useRef<(HTMLSpanElement | null)[]>([])
  const [faces, setFaces] = useState<string[]>([])
  const diceRef = useRef(shown)
  diceRef.current = shown

  useEffect(() => {
    if (phase !== 'shaking') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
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
    phase === 'shaking'
      ? '骰子滾動中…'
      : phase === 'covered'
        ? '點一下開盅'
        : phase === 'open'
          ? ''
          : '點一下投骰'

  return (
    <button
      type="button"
      className={`dc-root dc-${phase}`}
      disabled={disabled || phase === 'shaking' || n === 0}
      aria-label={phase === 'covered' ? '開盅' : '投骰'}
      onClick={onTap}
    >
      <span className="dc-stage" style={{ width: W, height: H }}>
        {shown.map((d, i) => (
          <span
            key={i}
            ref={(el) => {
              els.current[i] = el
            }}
            className="dc-die"
            style={{ width: size, height: size, fontSize: size * 0.42 }}
          >
            <span className={`dc-body dc-s${[4, 8, 10, 12, 20].includes(d.sides) ? d.sides : 6}`}>
              <Face sides={d.sides} label={phase === 'open' ? (d.result ?? '?') : (faces[i] ?? '?')} />
            </span>
          </span>
        ))}
        <span className="dc-cup" aria-hidden="true">
          <span className="dc-knob" />
        </span>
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
