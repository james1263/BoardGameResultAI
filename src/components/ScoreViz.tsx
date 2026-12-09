import { useEffect, useRef, useState } from 'react'
import { cellValue, type GameTableData } from '../lib/gameTable'
import { revealedTotal, rowRevealed } from '../lib/scoreReveal'
import { fmt, rowPoints } from '../lib/scoreSheet'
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
// 〔使用者決定 2026-12-09，規則 182，回「照建議」〕終局揭曉自動播一次（同一桌同一次開網頁只播一次），播的時候下方有「轉播字幕」，隨時可「跳過」直接看結果。
// 字幕由程式依分數變化產生（超前、被扣分、這項拿幾分），不用 AI、零費用。跳過只影響按的人自己的畫面。
const autoPlayed = new Set<string>()
const CAPTION_END_MS = 3500
// 〔使用者決定 2026-12-09〕字幕可關閉，存這支手機的瀏覽器，預設開；關了馬照跑
const CAP_KEY = 'boardgame-race-caption'
function loadCap(): boolean {
  try {
    return localStorage.getItem(CAP_KEY) !== '0'
  } catch {
    return true
  }
}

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
  const capTimer = useRef<number | null>(null)
  const [caption, setCaption] = useState<string | null>(null)
  const [capOn, setCapOn] = useState(loadCap)
  const replayRef = useRef<() => void>(() => undefined)
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
      if (capTimer.current !== null) window.clearTimeout(capTimer.current)
    },
    [],
  )

  // 揭曉的當下自動播一次（終局、或有人按了「結束」讓分數全揭曉）
  const ready = table.scoreRows.length > 0 && (order ?? table.players).some((p) => !p.left)
  useEffect(() => {
    if (!revealAll || !ready || autoPlayed.has(table.id)) return
    autoPlayed.add(table.id)
    replayRef.current()
  }, [revealAll, ready, table.id])

  const rows = table.scoreRows
  const live = (order ?? table.players).filter((p) => !p.left)
  if (rows.length === 0 || live.length === 0) return null

  const liveIds = live.map((p) => p.id)
  const shownRow = rows.map((row) => revealAll || rowRevealed(table, row, liveIds))
  const shownIdx = rows.map((_, i) => i).filter((i) => shownRow[i])
  // 這一刻要算進去的項目：重播時只算播到的那幾個
  const showRow = step !== null ? rows.map((_, ri) => shownIdx.indexOf(ri) >= 0 && shownIdx.indexOf(ri) < step) : shownRow

  const nameFor = (p: GameTableData['players'][number]) => (nameOf ? nameOf(p) : p.name)
  const pointsAt = (pid: string, ri: number) => rowPoints(rows[ri], cellValue(table, rows[ri], pid))
  // 揭曉到第 k 項時的淨分
  const netAtStep = (pid: string, k: number) => shownIdx.slice(0, k).reduce((sum, ri) => sum + pointsAt(pid, ri), 0)
  const leadersAt = (k: number) => {
    const nets = live.map((p) => ({ p, net: netAtStep(p.id, k) }))
    const top = Math.max(...nets.map((x) => x.net))
    return nets.filter((x) => x.net === top).map((x) => x.p)
  }
  // 剛揭曉第 s 項（1 起算）的轉播字幕：新的第一名 → 被扣分 → 這項最高分
  function captionAt(s: number): string {
    const ri = shownIdx[s - 1]
    const before = leadersAt(s - 1)
    const after = leadersAt(s)
    if (s > 1 && after.length === 1 && !(before.length === 1 && before[0].id === after[0].id)) return `🏁 ${nameFor(after[0])} 衝到第一！`
    const gains = live.map((p) => ({ p, pts: pointsAt(p.id, ri) }))
    const worst = gains.reduce((a, b) => (b.pts < a.pts ? b : a))
    if (worst.pts < 0) return `😵 ${nameFor(worst.p)} 被扣 ${fmt(-worst.pts)} 分`
    const best = gains.reduce((a, b) => (b.pts > a.pts ? b : a))
    if (best.pts > 0) return `👏 ${nameFor(best.p)} 這一項拿了 ${fmt(best.pts)} 分`
    return '這一項大家都沒分'
  }

  function toggleCap() {
    const next = !capOn
    setCapOn(next)
    if (!next) setCaption(null)
    try {
      localStorage.setItem(CAP_KEY, next ? '1' : '0')
    } catch {
      // 存不了就算了
    }
  }

  function stopTimers() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    if (capTimer.current !== null) window.clearTimeout(capTimer.current)
    timer.current = null
    capTimer.current = null
  }

  // 跳過：不播了，直接回到目前的結果
  function skip() {
    stopTimers()
    setStep(null)
    setCaption(null)
  }

  function replay() {
    stopTimers()
    const k = shownIdx.length
    if (k === 0) return
    let s = 0
    setStep(0)
    setCaption('🐎 各就各位……')
    const tick = () => {
      s += 1
      if (s > k) {
        timer.current = null
        setStep(null)
        const win = leadersAt(k).map(nameFor).join('、')
        setCaption(`🏆 ${win} 獲勝！`)
        capTimer.current = window.setTimeout(() => setCaption(null), CAPTION_END_MS)
      } else {
        setStep(s)
        setCaption(captionAt(s))
        timer.current = window.setTimeout(tick, STEP_MS)
      }
    }
    timer.current = window.setTimeout(tick, REPLAY_START_MS)
  }
  replayRef.current = replay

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
      {/* 終局才有轉播列；高度固定，字幕出現與消失版面不跳動 */}
      {revealAll && raceOk && (
        <div className="sv-cap" aria-live="polite">
          {capOn && caption && (
            <span key={caption} className="sv-cap-text">
              {caption}
            </span>
          )}
          {step !== null && (
            <button type="button" className="sv-skip" onClick={skip}>
              跳過
            </button>
          )}
          <button type="button" className={`sv-capbtn${capOn ? '' : ' off'}`} aria-pressed={capOn} aria-label={capOn ? '關閉轉播字幕' : '開啟轉播字幕'} onClick={toggleCap}>
            💬
          </button>
        </div>
      )}
    </section>
  )
}
