import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fmt } from '../lib/scoreSheet'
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

const LAP = 50 // 每 50 分跑一圈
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
}) {
  const k = w / 40
  const dark = `color-mix(in srgb, ${color} 68%, #000)`
  const chipR = w * 0.12
  return (
    <g transform={`translate(${x} ${y})`} aria-hidden="true">
      <ellipse className={`sr-shadow${hit ? ' hit' : ''}${me ? ' me' : ''}`} cx={0} cy={w * 0.3} rx={w * 0.36} ry={w * 0.07} fill={color} />
      <g className={`sr-bob${moving ? ' on' : ''}`}>
        {kind === 'felt' ? (
          <>
            <g transform={`scale(${face} 1)`}>
              <image href={felt(moving ? 'run' : 'stand')} x={-w / 2} y={-w / 2} width={w} height={w} />
            </g>
            <circle cx={0} cy={-w * 0.08} r={chipR} fill={color} stroke="#ffffff" strokeWidth={0.8} />
            {chipR >= 2.6 && (
              <text className="sr-letter" x={0} y={-w * 0.08 + chipR * 0.36} textAnchor="middle" style={{ fontSize: chipR * 1.2 }}>
                {letter}
              </text>
            )}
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
      {kind === 'horse' && chipR >= 2.4 && (
        <text className="sr-letter" x={-w * 0.04 * face} y={-w * 0.02} textAnchor="middle" style={{ fontSize: w * 0.2 }}>
          {letter}
        </text>
      )}
    </g>
  )
}

// 數字平滑追上目標值（棋子沿著橢圓慢慢跑，不是瞬間跳過去）
function useTween(target: Record<string, number>, ms: number): Record<string, number> {
  const [cur, setCur] = useState<Record<string, number>>(target)
  const curRef = useRef<Record<string, number>>(target)
  const raf = useRef<number | null>(null)
  const key = JSON.stringify(target)
  useEffect(() => {
    const from = { ...curRef.current }
    const to = JSON.parse(key) as Record<string, number>
    const t0 = performance.now()
    if (raf.current !== null) cancelAnimationFrame(raf.current)
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = 0.5 - Math.cos(Math.PI * t) / 2 // 慢起慢停，中間勻速（以前先快後慢，看起來像噴出去）
      const next: Record<string, number> = {}
      for (const k of Object.keys(to)) {
        const a = from[k] ?? to[k]
        next[k] = a + (to[k] - a) * e
      }
      curRef.current = next
      setCur(next)
      if (t < 1) raf.current = requestAnimationFrame(tick)
      else raf.current = null
    }
    raf.current = requestAnimationFrame(tick)
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current)
    }
  }, [key, ms])
  return cur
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
  const [feltOk, setFeltOk] = useState(true)
  const kind: RaceStyle = style === 'felt' && !feltOk ? 'horse' : style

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

  // 淨分往下掉＝被扣分：跳「−N」並閃紅，1.4 秒後收掉
  useEffect(() => {
    const hit: Record<string, { d: number; k: number }> = {}
    for (const lane of lanes) {
      const key = String(lane.p)
      const before = prev.current[key]
      if (!mute && before !== undefined && lane.net < before) hit[key] = { d: before - lane.net, k: Date.now() }
      prev.current[key] = lane.net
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
  }, [lanes, mute])

  const target: Record<string, number> = {}
  for (const l of lanes) target[String(l.p)] = l.net
  const shown = useTween(target, moveMs)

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
                  <span className="sr-no">{rankOf(lane.net)}</span>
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
            {innerRy >= 22 && (
              <>
                <text className="sr-center" x={CX} y={CY - 3} textAnchor="middle">
                  {LAP} 分
                </text>
                <text className="sr-center sr-center-sub" x={CX} y={CY + 13} textAnchor="middle">
                  ＝ 1 圈
                </text>
              </>
            )}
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
                if (kind === 'dot') {
                  const pr = me ? pawnR + 1.5 : pawnR
                  return (
                    <g key={`pawn-${lane.p}`} aria-hidden="true">
                      <circle cx={px} cy={py} r={pr} fill={color} className={`sr-dot${hit ? ' hit' : ''}${me ? ' me' : ''}`} />
                      {pr >= 6.5 && (
                        <text className="sr-letter" x={px} y={py + 3.5} textAnchor="middle">
                          {letter}
                        </text>
                      )}
                    </g>
                  )
                }
                // 小馬：還沒跑到目標分數＝正在跑；往左半圈時左右翻面
                const moving = Math.abs(cur - (target[key] ?? cur)) > 0.03
                const w = Math.max(18, Math.min(34, gap * 2.4)) * (me ? 1.12 : 1)
                return (
                  <HorsePawn
                    key={`pawn-${lane.p}`}
                    x={px}
                    y={py}
                    w={w}
                    color={color}
                    letter={letter}
                    face={dx >= 0 ? 1 : -1}
                    moving={moving}
                    me={me}
                    hit={hit}
                    kind={kind}
                  />
                )
              })}
          </svg>
          <button type="button" className="sr-style" aria-label={`棋子風格：${STYLE_NAME[kind]}（點一下換）`} onClick={cycleStyle}>
            {STYLE_ICON[kind]}
          </button>
          {corner}
        </div>
      </div>
    </section>
  )
}
