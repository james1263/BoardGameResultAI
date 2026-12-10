import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { fmt } from '../lib/scoreSheet'
import { LAP, photoFinish, stepEvents } from '../lib/raceEvents'
import { playFx, setRaceSound, useRaceSound } from '../lib/raceFx'
import '../styles/score-race.css'

// 計分表「賽馬」：橢圓形軌道，每位玩家一條同心橢圓跑道，每 50 分跑一圈；填一格、棋子就沿著橢圓往前跑。
// 填到扣分列（sign = −1）棋子往回跑、名次列閃紅、跳「−N」。位置＝目前淨分（含已填的扣分）。
// 排行列：分數最高的在最上面，依序往下，有人改分數就即時換位（動畫）。
// 還有扣分沒填的人顯示「⚠ 尚有 N 項扣分」；所有人所有格都填完才給 👑。
// 〔使用者決定 2026-12-07〕不管手機有沒有開「減少動態」都播放動畫。
// 〔使用者決定 2026-12-08〕橢圓軌道、每 50 分一圈、排行列依分數由高到低；小圓圈跑慢一點、要看得清楚。
// 版面（2026-12-08 第二版）：右邊是橢圓軌道（垂直置中，corner＝重播鈕在它右下角）；
// 左上是總分排行（名次、頭像、名字、總分）；左下是 below（折線圖）。
export type RaceLane = {
  p: number | string // 玩家位置或玩家格 id（資料依它存）
  name: string
  net: number // 目前淨分
  filled: number // 已填的格數（含 0；取自資源的列算已填）
  total: number // 總格數
  pendingPen: number // 還沒填的扣分列數
}

export const PLAYER_COLORS = ['#c0562f', '#2f7fc0', '#3f9a5a', '#a05bb8', '#c79a1d', '#2fa3a3', '#c0467f', '#6a7bd1', '#8a6d3b', '#4b8f8c', '#9b2226', '#588157', '#b5651d', '#00b4d8', '#6c757d']

const ROW_H = 34
// 橢圓軌道（橫的長橢圓，放在右半邊）：viewBox 320 × 230，圓心 (160, 120)；svg 寬度 100%，高度照比例，所以大小跟著手機寬度縮放
const VB_W = 320
const VB_H = 230
const CX = 160
const CY = 120
const RX = 148 // 最外圈水平半徑
const RY = 98 // 最外圈垂直半徑
// 棋子跑到新位置要花的時間（毫秒）。以前 0.7 秒太快看不清楚，2 秒也還是像噴的，2026-12-09 改成 3 秒、慢起慢停；重播時由外面依每一項的間隔傳進來
export const MOVE_MS = 3000

// 〔使用者決定 2026-12-09〕計分項目越多，跑道的彎道越多、越曲折：項目少於 3 項是平滑橢圓；之後每多一項多一個彎，最多 12 個。
// 跑道沿橢圓加上正弦起伏：半徑 ×（1 + a·sin(kθ)）；彎越多、起伏越小，窄欄才畫得下。起跑線在正上方（θ＝0，起伏為 0）。
function bendsOf(rowCount: number): { k: number; a: number } {
  const k = rowCount < 3 ? 0 : Math.min(12, rowCount)
  return { k, a: k === 0 ? 0 : Math.min(0.12, 0.9 / k) }
}
const CURVE_STEPS = 180
function curvePoint(rx: number, ry: number, theta: number, k: number, a: number) {
  const f = 1 + a * Math.sin(k * theta)
  return { x: CX + rx * Math.sin(theta) * f, y: CY - ry * Math.cos(theta) * f }
}
function curvePath(rx: number, ry: number, k: number, a: number): string {
  let d = ''
  for (let s = 0; s < CURVE_STEPS; s++) {
    const pt = curvePoint(rx, ry, (s / CURVE_STEPS) * Math.PI * 2, k, a)
    d += `${s === 0 ? 'M' : 'L'}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`
  }
  return `${d}Z`
}

// 〔使用者決定 2026-12-09，規則 182〕棋子風格可切換：動畫小馬（程式畫的）／羊毛氈小馬（圖片）／圓點；存這支手機的瀏覽器，預設動畫小馬。
// 羊毛氈圖放 public/race/horse-stand.webp（站姿，沒在跑時）與 horse-run.webp（奔跑，棋子移動中）；圖載不到就自動退回動畫小馬。
export type RaceStyle = 'horse' | 'felt' | 'dot'
const STYLE_KEY = 'boardgame-race-style'
const STYLES: RaceStyle[] = ['horse', 'felt', 'dot']
const STYLE_ICON: Record<RaceStyle, string> = { horse: '🐎', felt: '🧶', dot: '⚪' }
const STYLE_NAME: Record<RaceStyle, string> = { horse: '動畫小馬', felt: '羊毛氈小馬', dot: '圓點' }
export function loadStyle(): RaceStyle {
  try {
    const v = localStorage.getItem(STYLE_KEY)
    if (v === 'horse' || v === 'felt' || v === 'dot') return v
  } catch {
    // 讀不到就用預設
  }
  return 'horse'
}
const felt = (k: 'stand' | 'run') => `${import.meta.env.BASE_URL}race/horse-${k}.webp`

// 號碼布（馬側腹）：玩家顏色的底、白框、白字。一個字就是方的；完整名字會把布加寬、字縮小（最寬不超過馬身 0.6 倍）
function Cloth({ cx, cy, w, color, text }: { cx: number; cy: number; w: number; color: string; text: string }) {
  const chars = Array.from(text || '?')
  const h = w * 0.17
  let fs = chars.length <= 1 ? h * 0.74 : h * 0.58
  let bw = h * 1.15
  if (chars.length > 1) {
    fs = Math.min(fs, (w * 0.6 - h * 0.3) / (chars.length * 1.05))
    bw = Math.max(h * 1.15, chars.length * fs * 1.05 + h * 0.3)
  }
  return (
    <g>
      <rect x={cx - bw / 2} y={cy - h / 2} width={bw} height={h} rx={h * 0.22} fill={color} stroke="#ffffff" strokeWidth={Math.max(0.8, w * 0.008)} />
      <text className="sr-letter" x={cx} y={cy + fs * 0.36} textAnchor="middle" style={{ fontSize: fs }}>
        {text}
      </text>
    </g>
  )
}

// 一隻小馬（朝右畫；往左跑時左右翻面）。w＝整隻的寬（viewBox 單位）。身體顏色＝玩家顏色，背上有名字第一個字。
export function HorsePawn({
  x,
  y,
  w,
  color,
  letter,
  face,
  moving,
  me,
  hit,
  kind,
  lift = 0,
  spin = 0,
  label,
}: {
  x: number
  y: number
  w: number
  color: string
  letter: string
  face: 1 | -1
  moving: boolean
  me: boolean
  hit: boolean
  kind: 'horse' | 'felt'
  // 特效：往上跳起的高度（viewBox 單位）與原地轉圈的角度
  lift?: number
  spin?: number
  // 號碼布上的字；沒給就用 letter（名字第一個字）。同首字的玩家到終點時外面會傳完整名字進來
  label?: string
}) {
  const k = w / 40
  const dark = `color-mix(in srgb, ${color} 68%, #000)`
  const chipR = w * 0.12
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <ellipse className={`sr-shadow${hit ? ' hit' : ''}${me ? ' me' : ''}`} cx={0} cy={w * 0.3} rx={w * 0.36} ry={w * 0.07} fill={color} />
      <g transform={lift || spin ? `translate(0 ${-lift}) rotate(${spin})` : undefined}>
      <g className={`sr-bob${moving ? ' on' : ''}`}>
        {kind === 'felt' ? (
          <>
            <g transform={`scale(${face} 1)`}>
              <image href={felt(moving ? 'run' : 'stand')} x={-w / 2} y={-w / 2} width={w} height={w} />
            </g>
            {chipR >= 2.6 && <Cloth cx={(moving ? 0 : -w * 0.05) * face} cy={-w * 0.01} w={w} color={color} text={label ?? letter} />}
          </>
        ) : (
          <g className={moving ? 'sr-run' : ''} transform={`scale(${face * k} ${k}) translate(-20 -14)`}>
            <path d="M6 8 Q-1 8 1 19 Q4 14 7.5 12 Z" fill={dark} />
            <rect className="sr-leg a back" x={9} y={16} width={2.8} height={9.5} rx={1.4} fill={dark} />
            <rect className="sr-leg b back" x={24.5} y={16} width={2.8} height={9.5} rx={1.4} fill={dark} />
            <rect x={6} y={6.5} width={24.5} height={11.5} rx={5.7} fill={color} />
            <path d="M25 10 L31 1.5 Q35 -0.5 37.5 2.5 L32.5 14 Z" fill={color} />
            <path d="M25.5 9.5 L31 1.8 L33 2.8 L28.5 11.5 Z" fill={dark} />
            <ellipse cx={36.6} cy={5.2} rx={4.8} ry={3} transform="rotate(28 36.6 5.2)" fill={color} />
            <path d="M32.6 2.4 L33 -1 L35.4 1.4 Z" fill={color} />
            <circle cx={37.2} cy={4.1} r={0.8} fill="#2b2b2b" />
            <rect className="sr-leg b" x={13} y={16} width={2.8} height={9.5} rx={1.4} fill={color} />
            <rect className="sr-leg a" x={27.5} y={16} width={2.8} height={9.5} rx={1.4} fill={color} />
          </g>
        )}
      </g>
      {kind === 'horse' && chipR >= 2.4 && <Cloth cx={-w * 0.04 * face} cy={-w * 0.02} w={w} color={color} text={label ?? letter} />}
      </g>
    </g>
  )
}

// 〔使用者決定 2026-12-10〕兩段式移動：被扣分（香蕉皮）或最後一名逆轉成第一名（跳台）時，棋子先跑到障礙物（前方約 3 分），再「滑回」或「跳到」目標位置。
// 其他人一段直接跑過去。plan 由外面依「現在位置 → 新分數」算出，a＜0＝還在跑向障礙物，0～1＝踩上去之後的進度。
type Plan = { kind: 'banana' | 'jump'; via: number }
type Fx = { kind: 'banana' | 'jump'; via: number; a: number }
const RUN_FRAC = 0.38 // 第一段（跑向障礙物）佔整段時間的比例
const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2 // 慢起慢停，中間勻速（以前先快後慢，看起來像噴出去）

// 數字平滑追上目標值（棋子沿著橢圓慢慢跑，不是瞬間跳過去）
function useTween(
  target: Record<string, number>,
  ms: number,
  planOf: (from: Record<string, number>, to: Record<string, number>) => Record<string, Plan>,
): { cur: Record<string, number>; fx: Record<string, Fx> } {
  const [st, setSt] = useState<{ cur: Record<string, number>; fx: Record<string, Fx> }>({ cur: target, fx: {} })
  const curRef = useRef<Record<string, number>>(target)
  const raf = useRef<number | null>(null)
  const planRef = useRef(planOf)
  planRef.current = planOf
  const key = JSON.stringify(target)
  useEffect(() => {
    const from = { ...curRef.current }
    const to = JSON.parse(key) as Record<string, number>
    const plans = planRef.current(from, to)
    const t0 = performance.now()
    if (raf.current !== null) cancelAnimationFrame(raf.current)
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const next: Record<string, number> = {}
      const fx: Record<string, Fx> = {}
      for (const k of Object.keys(to)) {
        const a = from[k] ?? to[k]
        const p = plans[k]
        if (p && t < 1) {
          if (t < RUN_FRAC) {
            next[k] = a + (p.via - a) * ease(t / RUN_FRAC)
            fx[k] = { kind: p.kind, via: p.via, a: -1 }
          } else {
            const u = (t - RUN_FRAC) / (1 - RUN_FRAC)
            next[k] = p.via + (to[k] - p.via) * ease(u)
            fx[k] = { kind: p.kind, via: p.via, a: u }
          }
        } else {
          next[k] = a + (to[k] - a) * ease(t)
        }
      }
      curRef.current = next
      setSt({ cur: next, fx })
      if (t < 1) raf.current = requestAnimationFrame(tick)
      else raf.current = null
    }
    raf.current = requestAnimationFrame(tick)
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current)
    }
  }, [key, ms])
  return st
}

// 彩帶：從上面落下（頒獎與電視結尾用）。顏色與位置依序號固定，不用隨機，畫面才穩定。
const CONFETTI = ['#e63946', '#f6c744', '#2a9d8f', '#4361ee', '#f28482', '#9b5de5']
export function Confetti() {
  return (
    <div className="sr-confetti" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => (
        <span
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            background: CONFETTI[i % CONFETTI.length],
            animationDelay: `${((i * 53) % 100) / 100}s`,
            animationDuration: `${1.8 + ((i * 29) % 10) / 10}s`,
          }}
        />
      ))}
    </div>
  )
}

// 音效開關鈕（預設關閉；按下去那一下同時解鎖手機的聲音）
export function SoundBtn({ className = 'sr-sound' }: { className?: string }) {
  const on = useRaceSound()
  return (
    <button type="button" className={`${className}${on ? '' : ' off'}`} aria-pressed={on} aria-label={on ? '關閉音效與震動' : '開啟音效與震動'} onClick={() => setRaceSound(!on)}>
      {on ? '🔊' : '🔇'}
    </button>
  )
}

// 照片判定特寫：只看到第一、二名的馬頭和終點線（黑白格）。差距照真實分差：同分＝並排，差 1 分＝落後一點點（最多畫 3 分的差距）。
function PhotoFinish({ pair }: { pair: { color: string; letter: string; net: number }[] }) {
  const k = 2 // 馬放大倍率（HorsePawn 的 w = 40 × k）
  const LINE = 84
  const lead = pair[0].net
  return (
    <div className="sr-photo" aria-hidden="true">
      <svg viewBox="40 0 80 90" width="100%" style={{ display: 'block' }}>
        <rect x={40} y={0} width={80} height={90} fill="#2b3a2f" />
        {Array.from({ length: 12 }, (_, r) => (
          <g key={r}>
            <rect x={LINE} y={r * 7.5} width={3} height={3.75} fill="#ffffff" />
            <rect x={LINE + 3} y={r * 7.5 + 3.75} width={3} height={3.75} fill="#ffffff" />
            <rect x={LINE} y={r * 7.5 + 3.75} width={3} height={3.75} fill="#111111" />
            <rect x={LINE + 3} y={r * 7.5} width={3} height={3.75} fill="#111111" />
          </g>
        ))}
        {pair.map((p, i) => {
          const gapPts = Math.min(3, Math.max(0, lead - p.net))
          const hx = LINE + 3 - gapPts * 9 // 馬鼻尖的位置
          const hy = 24 + i * 42
          return (
            <g key={i}>
              <HorsePawn x={hx - 21 * k} y={hy + 9 * k} w={40 * k} color={p.color} letter={p.letter} face={1} moving={false} me={false} hit={false} kind="horse" />
              <circle cx={50} cy={hy - 14} r={5.5} fill={p.color} stroke="#ffffff" strokeWidth={0.8} />
              <text className="sr-letter" x={50} y={hy - 11} textAnchor="middle">
                {p.letter}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

// 起跑線在正上方：一圈圍著的火花（過圈煙火、跳台落地小星星共用）
function Sparks({ x, y, label, stars }: { x: number; y: number; label?: string; stars?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <circle key={i} className="sr-spark" r={stars ? 1.9 : 1.6} fill={CONFETTI[i % CONFETTI.length]} style={{ '--a': `${i * 36}deg`, '--r': `${stars ? 15 : 20}px` } as CSSProperties} />
      ))}
      {label && (
        <text className="sr-lap-text" y={-9} textAnchor="middle">
          {label}
        </text>
      )}
    </g>
  )
}

export default function ScoreRace({
  lanes,
  selP,
  below,
  corner,
  mute = false,
  moveMs = MOVE_MS,
  rowCount = 0,
}: {
  lanes: RaceLane[]
  selP: number | string | null
  // 左下角放的東西（折線圖）
  below?: ReactNode
  // 軌道右下角放的東西（重播鈕）
  corner?: ReactNode
  // 重播從頭開始那一格：分數回到 0，不要跳「−N」
  mute?: boolean
  moveMs?: number
  // 計分項目數：決定跑道有幾個彎
  rowCount?: number
}) {
  const prev = useRef<Record<string, number>>({})
  const [pops, setPops] = useState<Record<string, { d: number; k: number }>>({})
  const timers = useRef<number[]>([])
  const [style, setStyleState] = useState<RaceStyle>(loadStyle)
  const [menu, setMenu] = useState(false) // 重播、音效、換馬收在一顆圈圈裡
  const [feltOk, setFeltOk] = useState(true)
  const kind: RaceStyle = style === 'felt' && !feltOk ? 'horse' : style
  // 特效狀態：加速尾跡、煙火／小星星、頒獎（彩帶、照片判定）
  const [boosts, setBoosts] = useState<Record<string, number>>({})
  const [bursts, setBursts] = useState<{ id: number; key: string; kind: 'lap' | 'star'; lap: number }[]>([])
  const [party, setParty] = useState(false)
  const [photo, setPhoto] = useState(false)
  const keysRef = useRef<string[]>([])
  const burstId = useRef(0)
  const wasDone = useRef<boolean | null>(null)
  const allDoneNow = lanes.length >= 2 && lanes.every((l) => l.filled >= l.total)

  function cycleStyle() {
    const next = STYLES[(STYLES.indexOf(style) + 1) % STYLES.length]
    setStyleState(next)
    try {
      localStorage.setItem(STYLE_KEY, next)
    } catch {
      // 存不了就算了
    }
  }

  // 選了羊毛氈才預載圖；載不到就退回動畫小馬
  useEffect(() => {
    if (style !== 'felt') return
    let alive = true
    for (const k of ['stand', 'run'] as const) {
      const im = new Image()
      im.onerror = () => {
        if (alive) setFeltOk(false)
      }
      im.src = felt(k)
    }
    return () => {
      alive = false
    }
  }, [style])

  // 離開畫面才清計時器（不能跟著每次重畫清掉，否則「−N」會卡住不消失）
  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t))
    },
    [],
  )

  // 淨分往下掉＝被扣分：跳「−N」並閃紅，1.4 秒後收掉；另外依這一步的真實分數觸發特效（香蕉皮、跳台、加速、過圈），不加隨機道具
  useEffect(() => {
    const hit: Record<string, { d: number; k: number }> = {}
    const keys = lanes.map((l) => String(l.p))
    const fromArr = keys.map((k) => prev.current[k])
    const toArr = lanes.map((l) => l.net)
    for (const lane of lanes) {
      const key = String(lane.p)
      const before = prev.current[key]
      if (!mute && before !== undefined && lane.net < before) hit[key] = { d: before - lane.net, k: Date.now() }
      prev.current[key] = lane.net
    }
    if (!mute && fromArr.every((v) => v !== undefined) && fromArr.some((v, i) => v !== toArr[i])) {
      const ev = stepEvents(fromArr as number[], toArr)
      const addBoost: Record<string, number> = {}
      const addBurst: { id: number; key: string; kind: 'lap' | 'star'; lap: number }[] = []
      let anyHit = false
      ev.forEach((e, i) => {
        const key = keys[i]
        if (e.banana) {
          anyHit = true
          playFx('banana', moveMs * RUN_FRAC)
        }
        if (e.jump) {
          anyHit = true
          playFx('jump', moveMs * RUN_FRAC)
          burstId.current += 1
          addBurst.push({ id: burstId.current, key, kind: 'star', lap: 0 })
        }
        if (e.boost) addBoost[key] = Date.now()
        if (e.lap > 0) {
          burstId.current += 1
          addBurst.push({ id: burstId.current, key, kind: 'lap', lap: e.lap })
        }
      })
      if (!anyHit && Object.keys(addBoost).length > 0) playFx('boost')
      if (Object.keys(addBoost).length > 0) {
        setBoosts((cur) => ({ ...cur, ...addBoost }))
        timers.current.push(
          window.setTimeout(() => {
            setBoosts((cur) => {
              const next = { ...cur }
              for (const k of Object.keys(addBoost)) delete next[k]
              return next
            })
          }, moveMs + 400),
        )
      }
      if (addBurst.length > 0) {
        // 煙火與小星星等棋子跑到了再放
        timers.current.push(
          window.setTimeout(() => {
            setBursts((cur) => [...cur, ...addBurst])
            if (addBurst.some((b) => b.kind === 'lap')) playFx('lap')
            timers.current.push(
              window.setTimeout(() => {
                setBursts((cur) => cur.filter((b) => !addBurst.some((x) => x.id === b.id)))
              }, 1500),
            )
          }, moveMs * 0.92),
        )
      }
    }
    if (Object.keys(hit).length === 0) return
    setPops((cur) => ({ ...cur, ...hit }))
    const t = window.setTimeout(() => {
      setPops((cur) => {
        const next = { ...cur }
        for (const p of Object.keys(hit)) delete next[p]
        return next
      })
    }, 1400)
    timers.current.push(t)
  }, [lanes, mute, moveMs])

  // 頒獎：所有人所有格都填完（或補播／重播跑到最後）：第一名戴皇冠、彩帶落下、中間出現頒獎台；第一、二名差 1 分以內加「照片判定」閃光
  useEffect(() => {
    const was = wasDone.current
    wasDone.current = allDoneNow
    if (!allDoneNow || was === true || mute) return
    const delay = was === null ? 300 : moveMs
    const nets = lanes.map((l) => l.net)
    const t = window.setTimeout(() => {
      setParty(true)
      if (photoFinish(nets)) {
        setPhoto(true)
        playFx('photo')
        timers.current.push(window.setTimeout(() => setPhoto(false), 2600))
      }
      playFx('win', photoFinish(nets) ? 1500 : 0)
      timers.current.push(window.setTimeout(() => setParty(false), 5000))
    }, delay)
    timers.current.push(t)
  }, [allDoneNow, mute, moveMs, lanes])

  const target: Record<string, number> = {}
  for (const l of lanes) target[String(l.p)] = l.net
  keysRef.current = lanes.map((l) => String(l.p))
  const { cur: shown, fx } = useTween(target, moveMs, (from, to) => {
    if (mute) return {}
    const keys = keysRef.current
    const ev = stepEvents(
      keys.map((k) => from[k] ?? to[k] ?? 0),
      keys.map((k) => to[k] ?? 0),
    )
    const plans: Record<string, Plan> = {}
    keys.forEach((k, i) => {
      if (ev[i].banana) plans[k] = { kind: 'banana', via: ev[i].via }
      else if (ev[i].jump) plans[k] = { kind: 'jump', via: ev[i].via }
    })
    return plans
  })

  if (lanes.length < 2 || lanes[0]?.total === 0) return null

  const n = lanes.length
  const rowH = ROW_H
  // 每條跑道向內縮的距離（水平、垂直一樣，跑道寬度才會一致）
  const gap = Math.min(14, (RY - 34) / Math.max(1, n - 1))
  const pawnR = Math.max(3.5, gap / 2 - 0.5)
  const best = Math.max(...lanes.map((l) => l.net))
  const allDone = lanes.every((l) => l.filled >= l.total)
  const rankOf = (net: number) => 1 + lanes.filter((l) => l.net > net).length
  // 排行列：分數高的在上，同分依座位順序
  const sorted = lanes
    .map((l, i) => ({ l, i }))
    .sort((a, b) => b.l.net - a.l.net || a.i - b.i)
  const slot = new Map(sorted.map((s, idx) => [s.i, idx]))
  const { k: bendK, a: bendA } = bendsOf(rowCount)
  // 有起伏時整體縮小，彎到最外也不會超出畫面
  const sc = 1 / (1 + bendA)
  const RXe = RX * sc
  const RYe = RY * sc
  const innerRy = RYe - (n - 1) * gap

  return (
    <section className="sr-root" aria-label="算分賽馬">
      <div className="sr-body">
        <div className="sr-left">
          <ol className="sr-rank" style={{ height: n * rowH }}>
            {lanes.map((lane, i) => {
              const leader = lane.net === best
              const pop = pops[String(lane.p)]
              return (
                <li
                  key={lane.p}
                  className={`sr-row${lane.p === selP ? ' me' : ''}${pop ? ' hit' : ''}`}
                  style={{ top: (slot.get(i) ?? 0) * rowH, height: rowH - 4 }}
                  aria-label={`${lane.name}，目前 ${fmt(lane.net)} 分`}
                >
                  <span className="sr-no">{allDone && rankOf(lane.net) <= 3 ? ['🥇', '🥈', '🥉'][rankOf(lane.net) - 1] : rankOf(lane.net)}</span>
                  <span className="sr-chip" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} aria-hidden="true">
                    {(lane.name || '?').slice(0, 1)}
                  </span>
                  <span className="sr-name">
                    {allDone && leader ? '👑 ' : ''}
                    {lane.name}
                  </span>
                  <span className="sr-num">
                    {!allDone && lane.pendingPen > 0 && <small className="warn">⚠{lane.pendingPen}</small>}
                    <b>{fmt(lane.net)}</b>
                    {pop && (
                      <span key={pop.k} className="sr-pop">
                        −{fmt(pop.d)}
                      </span>
                    )}
                  </span>
                </li>
              )
            })}
          </ol>
          {below}
        </div>

        <div className="sr-stage">
          <svg className="sr-svg" viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" aria-label={`橢圓跑道，每 ${LAP} 分跑一圈`}>
            {lanes.map((lane, i) => (
              <path key={`ring-${lane.p}`} className="sr-ring" d={curvePath(RXe - i * gap, RYe - i * gap, bendK, bendA)} strokeWidth={Math.max(3, gap - 2)} strokeLinejoin="round" />
            ))}
            {/* 起跑／終點線在正上方 */}
            <line className="sr-start" x1={CX} x2={CX} y1={CY - RYe - gap / 2} y2={CY - (RYe - (n - 1) * gap) + gap / 2} />
            <text className="sr-flag" x={CX} y={CY - RYe - gap / 2 - 3} textAnchor="middle">
              🏁
            </text>
            {innerRy >= 30 && allDone && (
              <g aria-hidden="true">
                {sorted.slice(0, 3).map(({ l, i }, idx) => {
                  // 頒獎台：第 2 名在左、第 1 名在中、第 3 名在右
                  const slotX = [0, -30, 30][idx]
                  const h = [24, 17, 12][idx]
                  const color = PLAYER_COLORS[i % PLAYER_COLORS.length]
                  return (
                    <g key={`pod-${l.p}`} className="sr-podium" style={{ animationDelay: `${(2 - idx) * 0.18}s` }}>
                      <rect x={CX + slotX - 13} y={CY + 17 - h} width={26} height={h} rx={2} fill={`color-mix(in srgb, ${color} 55%, #c79a1d)`} />
                      <text className="sr-pod-no" x={CX + slotX} y={CY + 15} textAnchor="middle">
                        {idx + 1}
                      </text>
                      <circle cx={CX + slotX} cy={CY + 17 - h - 7} r={6.5} fill={color} stroke="#ffffff" strokeWidth={0.8} />
                      <text className="sr-letter" x={CX + slotX} y={CY + 17 - h - 4} textAnchor="middle">
                        {(l.name || '?').slice(0, 1)}
                      </text>
                    </g>
                  )
                })}
              </g>
            )}
            {innerRy >= 22 && !(innerRy >= 30 && allDone) && (
              <>
                <text className="sr-center" x={CX} y={CY - 3} textAnchor="middle">
                  {LAP} 分
                </text>
                <text className="sr-center sr-center-sub" x={CX} y={CY + 13} textAnchor="middle">
                  ＝ 1 圈
                </text>
              </>
            )}
            {/* 障礙物：香蕉皮（扣分）與跳台（最後一名逆轉成第一名），畫在棋子下面；棋子踩過就淡出 */}
            {lanes.map((lane, i) => {
              const f = fx[String(lane.p)]
              if (!f) return null
              const { x, y } = curvePoint(RXe - i * gap, RYe - i * gap, (f.via / LAP) * Math.PI * 2, bendK, bendA)
              const op = f.a < 0.55 ? 1 : Math.max(0, 1 - (f.a - 0.55) / 0.35)
              const sc2 = Math.max(1.2, Math.min(1.8, gap / 7))
              return (
                <g key={`obs-${lane.p}`} transform={`translate(${x} ${y + 2}) scale(${sc2})`} style={{ opacity: op }} aria-hidden="true">
                  {f.kind === 'banana' ? (
                    <>
                      <path d="M-7 1 Q-4 -7 6 -4 Q8 -3 7 -1 Q0 -2 -3 4 Q-6 5 -7 1 Z" fill="none" stroke="#ffffff" strokeWidth={2.4} strokeLinejoin="round" opacity={0.85} />
                      <path d="M-7 1 Q-4 -7 6 -4 Q8 -3 7 -1 Q0 -2 -3 4 Q-6 5 -7 1 Z" fill="#f6d33a" stroke="#a87b00" strokeWidth={0.8} strokeLinejoin="round" />
                      <path d="M6 -4 L8.5 -6.5" stroke="#6b4a00" strokeWidth={1.3} strokeLinecap="round" />
                      <path d="M-3 4 L-5.5 7.5 M-5 3 L-8.5 5.5" stroke="#f6d33a" strokeWidth={1.6} strokeLinecap="round" />
                      {f.a >= 0 && f.a < 0.6 && (
                        <text className="sr-lap-text" y={-7} textAnchor="middle">
                          💫
                        </text>
                      )}
                    </>
                  ) : (
                    <>
                      <path d="M-8 4 L8 4 L8 -4 Z" fill="#b9854a" stroke="#6b4a2a" strokeWidth={0.8} strokeLinejoin="round" />
                      <path d="M-1 4 L3 0.2 M3 4 L6 1" stroke="#f3e2c0" strokeWidth={1} strokeLinecap="round" />
                    </>
                  )}
                </g>
              )
            })}
            {lanes
              .map((lane, i) => ({ lane, i }))
              // 自己畫在最上面
              .sort((u, v) => Number(u.lane.p === selP) - Number(v.lane.p === selP))
              .map(({ lane, i }) => {
                const rx = RXe - i * gap
                const ry = RYe - i * gap
                const me = lane.p === selP
                const key = String(lane.p)
                const cur = shown[key] ?? lane.net
                const theta = (cur / LAP) * Math.PI * 2
                const { x: px, y: py } = curvePoint(rx, ry, theta, bendK, bendA)
                // 水平移動方向（往左跑就左右翻面）
                const dx = rx * (Math.cos(theta) * (1 + bendA * Math.sin(bendK * theta)) + Math.sin(theta) * bendA * bendK * Math.cos(bendK * theta))
                const hit = !!pops[key]
                const color = PLAYER_COLORS[i % PLAYER_COLORS.length]
                const letter = (lane.name || '?').slice(0, 1)
                const f = fx[key]
                const face: 1 | -1 = dx >= 0 ? 1 : -1
                const leader = allDone && lane.net === best
                // 特效動作：跳台＝拋物線跳起；香蕉皮＝原地轉一圈（踩到之後才開始）
                const wBase = Math.max(18, Math.min(34, gap * 2.4)) * (me ? 1.12 : 1)
                let lift = 0
                let spin = 0
                if (f && f.a >= 0) {
                  if (f.kind === 'jump') lift = Math.sin(Math.PI * f.a) * Math.min(26, wBase * 0.9)
                  else spin = f.a < 0.55 ? (f.a / 0.55) * 360 : 0
                }
                const trail = boosts[key] !== undefined
                const trailEl = trail ? (
                  <g key={`boost-${lane.p}`} transform={`translate(${px} ${py}) scale(${-face} 1)`} className="sr-boost" aria-hidden="true">
                    <line x1={wBase * 0.3} x2={wBase * 1.0} y1={-3} y2={-3} />
                    <line x1={wBase * 0.4} x2={wBase * 1.15} y1={1} y2={1} />
                    <line x1={wBase * 0.3} x2={wBase * 0.9} y1={5} y2={5} />
                    <circle cx={wBase * 0.55} cy={-5} r={1.5} fill="#ffb703" />
                    <circle cx={wBase * 0.85} cy={3} r={1.2} fill="#fb5607" />
                  </g>
                ) : null
                const crown = leader ? (
                  <text key={`crown-${lane.p}`} className="sr-crown" x={px} y={py - wBase * 0.5 - lift} textAnchor="middle" style={{ fontSize: Math.max(9, wBase * 0.42) }} aria-hidden="true">
                    👑
                  </text>
                ) : null
                if (kind === 'dot') {
                  const pr = me ? pawnR + 1.5 : pawnR
                  return (
                    <g key={`pawn-${lane.p}`} aria-hidden="true">
                      {trailEl}
                      <circle cx={px} cy={py - lift} r={pr} fill={color} className={`sr-dot${hit ? ' hit' : ''}${me ? ' me' : ''}`} />
                      {pr >= 6.5 && (
                        <text className="sr-letter" x={px} y={py - lift + 3.5} textAnchor="middle">
                          {letter}
                        </text>
                      )}
                      {crown}
                    </g>
                  )
                }
                // 小馬：還沒跑到目標分數＝正在跑；往左半圈時左右翻面
                const moving = Math.abs(cur - (target[key] ?? cur)) > 0.03
                return (
                  <g key={`pawn-${lane.p}`}>
                    {trailEl}
                    <HorsePawn x={px} y={py} w={wBase} color={color} letter={letter} face={face} moving={moving} me={me} hit={hit} kind={kind} lift={lift} spin={spin} />
                    {crown}
                  </g>
                )
              })}
            {bursts.map((b) => {
              const idx = lanes.findIndex((l) => String(l.p) === b.key)
              if (idx < 0) return null
              const rx = RXe - idx * gap
              const ry = RYe - idx * gap
              const th = b.kind === 'lap' ? 0 : ((shown[b.key] ?? lanes[idx].net) / LAP) * Math.PI * 2
              const { x, y } = curvePoint(rx, ry, th, bendK, bendA)
              return <Sparks key={b.id} x={x} y={y} stars={b.kind === 'star'} label={b.kind === 'lap' ? `🏁${b.lap}` : undefined} />
            })}
          </svg>
          {party && <Confetti />}
          {photo && <PhotoFinish pair={sorted.slice(0, 2).map(({ l, i }) => ({ color: PLAYER_COLORS[i % PLAYER_COLORS.length], letter: (l.name || '?').slice(0, 1), net: l.net }))} />}
          <div className="sr-menu">
            {menu && (
              <>
                {corner}
                <SoundBtn />
                <button type="button" className="sr-style" aria-label={`棋子風格：${STYLE_NAME[kind]}（點一下換）`} onClick={cycleStyle}>
                  {STYLE_ICON[kind]}
                </button>
              </>
            )}
            <button type="button" className="sr-toggle" aria-label="賽道設定" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              {menu ? '✕' : '⚙️'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
