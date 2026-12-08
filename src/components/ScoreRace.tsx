import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fmt } from '../lib/scoreSheet'
import '../styles/score-race.css'

// 計分表「賽馬」：圓形軌道，每位玩家一條同心圓跑道，每 50 分跑一圈；填一格、棋子就沿著圓弧往前跑。
// 填到扣分列（sign = −1）棋子往回跑、名次列閃紅、跳「−N」。位置＝目前淨分（含已填的扣分）。
// 軌道下面是排行列：分數最高的在最上面，依序往下，有人改分數就即時換位（動畫）。
// 還有扣分沒填的人顯示「⚠ 尚有 N 項扣分」；所有人所有格都填完才給 👑 與最終名次，在那之前領先者只標「暫時領先」。
// 〔使用者決定 2026-12-07〕不管手機有沒有開「減少動態」都播放動畫。
// 〔使用者決定 2026-12-08〕圓形軌道、每 50 分一圈、排行列依分數由高到低。
// 版面（2026-12-08）：左邊是排行（名次、名字、總分），右邊是圓形軌道；overlay（折線圖小框）在軌道右上角，corner（重播鈕）在右下角。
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
const C = 150 // 圓心
const R = 128 // 最外圈半徑

export default function ScoreRace({
  lanes,
  selP,
  overlay,
  corner,
  mute = false,
}: {
  lanes: RaceLane[]
  selP: number | string | null
  overlay?: ReactNode
  corner?: ReactNode
  // 重播從頭開始那一格：分數回到 0，不要跳「−N」
  mute?: boolean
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

  if (lanes.length < 2 || lanes[0]?.total === 0) return null

  const n = lanes.length
  const rowH = ROW_H
  const gap = Math.min(16, (R - 36) / Math.max(1, n - 1))
  const pawnR = Math.max(4.5, gap / 2 - 1)
  const best = Math.max(...lanes.map((l) => l.net))
  const allDone = lanes.every((l) => l.filled >= l.total)
  const rankOf = (net: number) => 1 + lanes.filter((l) => l.net > net).length
  // 排行列：分數高的在上，同分依座位順序
  const sorted = lanes
    .map((l, i) => ({ l, i }))
    .sort((a, b) => b.l.net - a.l.net || a.i - b.i)
  const slot = new Map(sorted.map((s, idx) => [s.i, idx]))

  return (
    <section className="sr-root" aria-label="算分賽馬">
      <div className="sr-body">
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
        <div className="sr-stage">
          <svg className="sr-svg" viewBox="0 0 300 300" role="img" aria-label={`圓形跑道，每 ${LAP} 分跑一圈`}>
              {lanes.map((lane, i) => (
                <circle key={`ring-${lane.p}`} className="sr-ring" cx={C} cy={C} r={R - i * gap} strokeWidth={Math.max(3, gap - 2)} />
              ))}
              {/* 起跑／終點線在正上方 */}
              <line className="sr-start" x1={C} x2={C} y1={C - R - gap / 2} y2={C - (R - (n - 1) * gap) + gap / 2} />
              <text className="sr-flag" x={C} y={C - R - gap / 2 - 3} textAnchor="middle">
                🏁
              </text>
              <text className="sr-center" x={C} y={C - 3} textAnchor="middle">
                {LAP} 分
              </text>
              <text className="sr-center sr-center-sub" x={C} y={C + 13} textAnchor="middle">
                ＝ 1 圈
              </text>
              {lanes.map((lane, i) => {
                const r = R - i * gap
                const me = lane.p === selP
                const deg = (lane.net / LAP) * 360
                const pr = me ? pawnR + 2 : pawnR
                const hit = !!pops[String(lane.p)]
                return (
                  <g
                    key={`pawn-${lane.p}`}
                    className="sr-pawn"
                    style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${C}px ${C}px` }}
                    aria-hidden="true"
                  >
                    <circle cx={C} cy={C - r} r={pr} fill={PLAYER_COLORS[i % PLAYER_COLORS.length]} className={`sr-dot${hit ? ' hit' : ''}${me ? ' me' : ''}`} />
                    {pr >= 6.5 && (
                      <text
                        className="sr-letter"
                        x={C}
                        y={C - r + 4}
                        textAnchor="middle"
                        style={{ transform: `rotate(${-deg}deg)`, transformOrigin: `${C}px ${C - r}px` }}
                      >
                        {(lane.name || '?').slice(0, 1)}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          {overlay}
          {corner}
        </div>
      </div>
    </section>
  )
}
