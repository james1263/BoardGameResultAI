import { useEffect, useRef, useState } from 'react'
import { cellValue, type GameTableData } from '../lib/gameTable'
import { revealedTotal, rowRevealed } from '../lib/scoreReveal'
import { rowPoints } from '../lib/scoreSheet'
import ScoreRace, { MOVE_MS, PLAYER_COLORS, type RaceLane } from './ScoreRace'
import ScoreLine, { type LineSeries } from './ScoreLine'
import '../styles/score-race.css'

// 分數顯示（2026-12-08 使用者決定：不再有「賽馬｜折線圖｜兩者」分頁，固定顯示兩者；第二版版面）：
// 右邊橢圓賽馬軌道（置中，右下角有「重播」鈕），左上總分排行（名次、名字、總分），左下折線圖。
// 只算「所有在場玩家都填完」的項目（revealAll＝終局，全部算）。聚會房間的計分頁與終局記分板共用。
// 重播：從 0 分開始，依計分項目順序一項一項播到目前的結果，每個項目 1.2 秒（項目越多總時間越長）；播放中再按一次就從頭；播完回到目前的即時結果。
const STEP_MS = 1200
// 先停在 0 分一下，讓棋子退回起點，再開始播第 1 項
const REPLAY_START_MS = 400

export default function ScoreViz({
  table,
  selP,
  nameOf,
  order,
  revealAll = false,
}: {
  table: GameTableData
  selP: string | number | null
  // 座位順序（顏色依它；和計分紙傳同一份）。沒傳就用桌上的順序
  order?: GameTableData['players']
  nameOf?: (p: GameTableData['players'][number]) => string
  // 終局：全部揭曉。否則只算「所有在場玩家都填完」的項目
  revealAll?: boolean
}) {
  // step＝null：顯示即時結果；數字：重播中，目前播到第幾個項目
  const [step, setStep] = useState<number | null>(null)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const rows = table.scoreRows
  const live = (order ?? table.players).filter((p) => !p.left)
  if (rows.length === 0 || live.length === 0) return null

  const liveIds = live.map((p) => p.id)
  const shownRow = rows.map((row) => revealAll || rowRevealed(table, row, liveIds))
  const shownIdx = rows.map((_, i) => i).filter((i) => shownRow[i])
  // 這一刻要算進去的項目：重播時只算播到的那幾個
  const showRow = step !== null ? rows.map((_, ri) => shownIdx.indexOf(ri) >= 0 && shownIdx.indexOf(ri) < step) : shownRow

  function replay() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    const k = shownIdx.length
    if (k === 0) return
    let s = 0
    setStep(0)
    const tick = () => {
      s += 1
      if (s > k) {
        timer.current = null
        setStep(null)
      } else {
        setStep(s)
        timer.current = window.setTimeout(tick, STEP_MS)
      }
    }
    timer.current = window.setTimeout(tick, REPLAY_START_MS)
  }

  const netOf = (pid: string) =>
    step === null ? revealedTotal(table, pid, liveIds, revealAll) : rows.reduce((sum, row, ri) => (showRow[ri] ? sum + rowPoints(row, cellValue(table, row, pid)) : sum), 0)

  const lanes: RaceLane[] = live.map((p) => {
    let filled = 0
    let pendingPen = 0
    rows.forEach((row, ri) => {
      if (showRow[ri]) filled += 1
      else if (!shownRow[ri] && row.sign === -1) pendingPen += 1
    })
    return { p: p.id, name: nameOf ? nameOf(p) : p.name, net: netOf(p.id), filled, total: rows.length, pendingPen }
  })

  const series: LineSeries[] = live.map((p, idx) => {
    let sum = 0
    const pts = [{ i: 0, v: 0 }]
    rows.forEach((row, ri) => {
      if (!showRow[ri]) return
      sum += rowPoints(row, cellValue(table, row, p.id))
      pts.push({ i: ri + 1, v: sum })
    })
    return { id: p.id, name: nameOf ? nameOf(p) : p.name, color: PLAYER_COLORS[idx % PLAYER_COLORS.length], pts }
  })

  // 賽馬至少要 2 位玩家；不夠人就只顯示折線圖
  const raceOk = lanes.length >= 2 && lanes[0]?.total !== 0

  return (
    <section className="sv-root" aria-label="分數顯示">
      {raceOk ? (
        <ScoreRace
          lanes={lanes}
          selP={selP}
          mute={step === 0}
          // 重播時每項 1.2 秒，棋子在下一項開始前跑到位；平常 2 秒慢慢跑
          moveMs={step === null ? MOVE_MS : Math.round(STEP_MS * 0.9)}
          below={<ScoreLine series={series} k={rows.length} selP={selP} mini />}
          corner={
            <button type="button" className="sv-replay" aria-label="重播" disabled={shownIdx.length === 0} onClick={replay}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7" />
                <path d="M3 4v5h5" />
              </svg>
            </button>
          }
        />
      ) : (
        <ScoreLine series={series} k={rows.length} selP={selP} />
      )}
    </section>
  )
}
