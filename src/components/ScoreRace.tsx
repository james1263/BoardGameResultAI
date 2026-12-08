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
// 橢圓軌道（直的橢圓，剛好放進右邊窄欄）：viewBox 200 × 320，圓心 (100, 164)
const VB_W = 200
const VB_H = 320
const CX = 100
const CY = 164
const RX = 92 // 最外圈水平半徑
const RY = 140 // 最外圈垂直半徑
// 棋子跑到新位置要花的時間（毫秒）。以前 0.7 秒太快看不清楚，改成 2 秒；重播時由外面依每一項的間隔傳進來
export const MOVE_MS = 2000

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
      const e = 1 - Math.pow(1 - t, 3) // 先快後慢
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
}) {
  const prev = useRef<Record<string, number>>({})
  const [pops, setPops] = useState<Record<string, { d: number; k: number }>>({})
  const timers = useRef<number[]>([])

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
  const gap = Math.min(14, (RX - 34) / Math.max(1, n - 1))
  const pawnR = Math.max(3.5, gap / 2 - 0.5)
  const best = Math.max(...lanes.map((l) => l.net))
  const allDone = lanes.every((l) => l.filled >= l.total)
  const rankOf = (net: number) => 1 + lanes.filter((l) => l.net > net).length
  // 排行列：分數高的在上，同分依座位順序
  const sorted = lanes
    .map((l, i) => ({ l, i }))
    .sort((a, b) => b.l.net - a.l.net || a.i - b.i)
  const slot = new Map(sorted.map((s, idx) => [s.i, idx]))
  const innerRx = RX - (n - 1) * gap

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
              <ellipse key={`ring-${lane.p}`} className="sr-ring" cx={CX} cy={CY} rx={RX - i * gap} ry={RY - i * gap} strokeWidth={Math.max(3, gap - 2)} />
            ))}
            {/* 起跑／終點線在正上方 */}
            <line className="sr-start" x1={CX} x2={CX} y1={CY - RY - gap / 2} y2={CY - (RY - (n - 1) * gap) + gap / 2} />
            <text className="sr-flag" x={CX} y={CY - RY - gap / 2 - 3} textAnchor="middle">
              🏁
            </text>
            {innerRx >= 30 && (
              <>
                <text className="sr-center" x={CX} y={CY - 3} textAnchor="middle">
                  {LAP} 分
                </text>
                <text className="sr-center sr-center-sub" x={CX} y={CY + 13} textAnchor="middle">
                  ＝ 1 圈
                </text>
              </>
            )}
            {lanes.map((lane, i) => {
              const rx = RX - i * gap
              const ry = RY - i * gap
              const me = lane.p === selP
              const theta = ((shown[String(lane.p)] ?? lane.net) / LAP) * Math.PI * 2
              const px = CX + rx * Math.sin(theta)
              const py = CY - ry * Math.cos(theta)
              const pr = me ? pawnR + 1.5 : pawnR
              const hit = !!pops[String(lane.p)]
              return (
                <g key={`pawn-${lane.p}`} aria-hidden="true">
                  <circle cx={px} cy={py} r={pr} fill={PLAYER_COLORS[i % PLAYER_COLORS.length]} className={`sr-dot${hit ? ' hit' : ''}${me ? ' me' : ''}`} />
                  {pr >= 6.5 && (
                    <text className="sr-letter" x={px} y={py + 3.5} textAnchor="middle">
                      {(lane.name || '?').slice(0, 1)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
          {corner}
        </div>
      </div>
    </section>
  )
}
