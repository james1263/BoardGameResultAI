import { useSyncExternalStore } from 'react'
import { cellValue, linkedResource, totalOf, type GameTableData } from './gameTable'
import { rowPoints } from './scoreSheet'

// 分數揭曉：某一個計分項目（一排）要所有在場玩家都填完，那一排才算「揭曉」。
// 揭曉前，別人的分數顯示「?」，總分、名次、賽馬、折線圖都只算已揭曉的排。
// 〔使用者決定 2026-12-08〕終局（記分板出現或結束這桌）一律全部揭曉。
// 〔使用者決定 2026-12-09〕計分項目的「最後三分之一」要等所有在場玩家把這幾項都填完才一起揭曉（中途別人看到「?」，賽馬、折線圖、總分也都不算）。
// 〔AI 預設，使用者未指定〕三分之一的項目數＝總項目數 ÷ 3 四捨五入（至少 1 項）；總項目少於 3 項時不適用。

// 〔使用者決定 2026-12-09〕電視轉播：最後三分之一全部填完時，ScoreViz 開始播電視（狀態 playing），播的期間這幾項對所有人都還「不算揭曉」；
// 電視播完（done）才放出分數。只存在這支手機的這次開網頁；ScoreViz 離開畫面時會自動結束，不會卡住。
type TvStatus = 'playing' | 'done'
const tvMap = new Map<string, TvStatus>()
const tvListeners = new Set<() => void>()
const tvEmit = () => tvListeners.forEach((f) => f())
export const tvStatus = (id: string): TvStatus | undefined => tvMap.get(id)
export function startTv(id: string) {
  if (tvMap.has(id)) return
  tvMap.set(id, 'playing')
  tvEmit()
}
export function endTv(id: string) {
  if (tvMap.get(id) === 'done') return
  tvMap.set(id, 'done')
  tvEmit()
}
// 讓畫面跟著電視狀態重畫（分數表與 ScoreViz 都要呼叫）
export function useTvStatus(id: string): TvStatus | undefined {
  return useSyncExternalStore(
    (cb) => {
      tvListeners.add(cb)
      return () => {
        tvListeners.delete(cb)
      }
    },
    () => tvMap.get(id),
  )
}

// 〔使用者決定 2026-12-09，規則 185③ 補充〕賽況提示：鍵盤開著時看不到下方的賽馬，
// 有新揭曉的項目就通知計分紙（ScoreGrid）冒出提示條；點提示條才收鍵盤並捲到賽馬。只存在這支手機的這次開網頁。
const unseenMap = new Map<string, number>()
const unseenListeners = new Set<() => void>()
export function setUnseen(id: string, n: number) {
  if ((unseenMap.get(id) ?? 0) === n) return
  if (n === 0) unseenMap.delete(id)
  else unseenMap.set(id, n)
  unseenListeners.forEach((f) => f())
}
export function useUnseen(id: string): number {
  return useSyncExternalStore(
    (cb) => {
      unseenListeners.add(cb)
      return () => {
        unseenListeners.delete(cb)
      }
    },
    () => unseenMap.get(id) ?? 0,
  )
}
// 賽馬區塊（ScoreViz）登記自己的元素，讓提示條知道要捲去哪
const vizEls = new Map<string, HTMLElement>()
export function registerViz(id: string, el: HTMLElement | null) {
  if (el) vizEls.set(id, el)
  else vizEls.delete(id)
}
// 收鍵盤，等畫面高度回復後把賽馬捲到中央（有開減少動態效果就不用平滑捲動）
export function showViz(id: string) {
  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()
  window.setTimeout(() => {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    vizEls.get(id)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  }, 350)
}

export type ScoreRowT = GameTableData['scoreRows'][number]

export function isFilled(table: GameTableData, pid: string, row: ScoreRowT): boolean {
  return !!linkedResource(table, row) || table.scores[pid]?.[row.id] !== undefined
}

// 最後三分之一的項目（總項目少於 3 項時為空）
export function lateRows(table: GameTableData): ScoreRowT[] {
  const n = table.scoreRows.length
  if (n < 3) return []
  return table.scoreRows.slice(n - Math.max(1, Math.round(n / 3)))
}

// 這一排還沒揭曉所缺的在場玩家 id。一般項目：沒填這一排的人；最後三分之一：沒把那幾項全填完的人
export function missingIds(table: GameTableData, row: ScoreRowT, liveIds: string[]): string[] {
  const late = lateRows(table)
  const inLate = late.some((r) => r.id === row.id)
  const group = inLate ? late : [row]
  const miss = liveIds.filter((id) => !group.every((r) => isFilled(table, id, r)))
  // 電視還在播：最後三分之一對大家都先當作沒揭曉
  if (inLate && miss.length === 0 && liveIds.length > 0 && tvMap.get(table.id) === 'playing') return liveIds
  return miss
}

export function rowRevealed(table: GameTableData, row: ScoreRowT, liveIds: string[]): boolean {
  return missingIds(table, row, liveIds).length === 0
}

// 只算已揭曉的排；revealAll 時等於原本的 totalOf
export function revealedTotal(table: GameTableData, pid: string, liveIds: string[], revealAll: boolean): number {
  if (revealAll) return totalOf(table, pid)
  let sum = 0
  for (const row of table.scoreRows) {
    if (!rowRevealed(table, row, liveIds)) continue
    sum += rowPoints(row, cellValue(table, row, pid))
  }
  return sum
}
