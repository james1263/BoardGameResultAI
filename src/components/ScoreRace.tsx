import { useEffect, useRef, useState } from 'react'
import { fmt } from '../lib/scoreSheet'
import '../styles/score-race.css'

// 計分表「賽馬」：每位玩家一條跑道，填一格、棋子就往前跑；填到扣分列（sign = −1）棋子往回滑、閃紅、跳「−N」。
// 位置＝目前淨分（含已填的扣分）；跑道終點附近是目前最高分的人，其他人按比例。
// 還有扣分沒填的人顯示「⚠ 尚有 N 項扣分」；所有人所有格都填完才給 👑 與最終名次，在那之前領先者只標「暫時領先」。
// 〔使用者決定 2026-12-07〕不管手機有沒有開「減少動態」都播放動畫。
export type RaceLane = {
  p: number | string // 玩家位置或玩家格 id（資料依它存）
  name: string
  net: number // 目前淨分
  filled: number // 已填的格數（含 0；取自資源的列算已填）
  total: number // 總格數
  pendingPen: number // 還沒填的扣分列數
}

const COLORS = ['#c0562f', '#2f7fc0', '#3f9a5a', '#a05bb8', '#c79a1d', '#2fa3a3', '#c0467f', '#6a7bd1']

export default function ScoreRace({ lanes, selP }: { lanes: RaceLane[]; selP: number | string | null }) {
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
      if (before !== undefined && lane.net < before) hit[key] = { d: before - lane.net, k: Date.now() }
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
  }, [lanes])

  if (lanes.length < 2 || lanes[0]?.total === 0) return null

  const maxNet = Math.max(1, ...lanes.map((l) => l.net))
  const best = Math.max(...lanes.map((l) => l.net))
  const allDone = lanes.every((l) => l.filled >= l.total)
  const ranks = [...lanes].sort((a, b) => b.net - a.net)
  const rankOf = (net: number) => ranks.findIndex((l) => l.net === net) + 1

  return (
    <section className="sr-root" aria-label="算分賽馬">
      <h4 className="sr-title">算分賽馬</h4>
      <ul className="sr-lanes">
        {lanes.map((lane, i) => {
          const pct = lane.net <= 0 ? 0 : Math.min(1, lane.net / maxNet) * 90
          const done = lane.filled >= lane.total
          const leader = lane.net === best
          const pop = pops[String(lane.p)]
          return (
            <li
              key={lane.p}
              className={`sr-lane${lane.p === selP ? ' me' : ''}${pop ? ' hit' : ''}`}
              aria-label={`${lane.name}，目前 ${fmt(lane.net)} 分`}
            >
              <span className="sr-name">{lane.name}</span>
              <div className="sr-track">
                <span className="sr-flag" aria-hidden="true">
                  🏁
                </span>
                <span
                  className="sr-pawn"
                  style={{ left: `${pct}%`, background: COLORS[i % COLORS.length] }}
                  aria-hidden="true"
                >
                  {(lane.name || '?').slice(0, 1)}
                </span>
                {pop && (
                  <span key={pop.k} className="sr-pop" style={{ left: `${pct}%` }} aria-hidden="true">
                    −{fmt(pop.d)}
                  </span>
                )}
              </div>
              <span className="sr-num">
                <b>{fmt(lane.net)}</b>
                {allDone ? (
                  <small>
                    {leader ? '👑 ' : ''}第 {rankOf(lane.net)} 名
                  </small>
                ) : lane.pendingPen > 0 ? (
                  <small className="warn">⚠ 尚有 {lane.pendingPen} 項扣分</small>
                ) : done ? (
                  <small>✔ 填完</small>
                ) : leader && lane.net > 0 ? (
                  <small>暫時領先</small>
                ) : null}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
