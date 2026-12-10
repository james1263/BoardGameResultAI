import { useSyncExternalStore } from 'react'
import { cellValue, linkedResource, totalOf, type GameTableData } from './gameTable'
import { rowPoints } from './scoreSheet'

// 分數揭曉：某一個計分項目（一排）要所有在場玩家都填完，那一排才算「揭曉」。
// 揭曉前，別人的分數顯示「?」，總分、名次、賽馬、折線圖都只算已揭曉的排。
// 〔使用者決定 2026-12-08〕終局（記分板出現或結束這桌）一律全部揭曉。
// 〔使用者決定 2026-12-09〕計分項目的「最後三分之一」要等所有在場玩家把這幾項都填完才一起揭曉（中途別人看到「?」，賽馬、折線圖、總分也都不算）。
// 〔使用者決定 2026-12-10〕三分之一的項目數＝總項目數 ÷ 3 無條件進位（7 項＝3 項、4～6 項＝2 項）；總項目少於 3 項時不適用。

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
// 最後三分之一又變成沒全部填完（清掉分數、再來一局、有人改成沒填）時，把已播完的電視狀態清掉，下次填完才能再播一次；正在播的不動
export function resetTv(id: string) {
  if (tvMap.get(id) !== 'done') return
  tvMap.delete(id)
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

// 〔使用者決定 2026-12-09，規則 185①〕電視跳過：不存資料庫，走房間 Realtime channel 的 Presence。
// 每支手機標記自己電視的狀態（playing＝正在看、skip＝已按跳過、force＝管理員強制跳過）；
// 「在場」＝Presence 名單上、而且座位沒離開的人。所有還在 playing 的人都按了跳過，電視就提早結束。
export type TvMark = 'playing' | 'skip' | 'force'
export type TvPresence = { table: string; player: string | null; tv: TvMark }
const NO_PRESENCE: TvPresence[] = []
let presenceSnap = new Map<string, TvPresence[]>()
const presenceListeners = new Set<() => void>()
// 由 gameTableSync 的 Presence sync 事件呼叫
export function setPresenceAll(list: TvPresence[]) {
  const m = new Map<string, TvPresence[]>()
  for (const e of list) m.set(e.table, [...(m.get(e.table) ?? []), e])
  presenceSnap = m
  presenceListeners.forEach((f) => f())
}
export function usePresence(tableId: string): TvPresence[] {
  return useSyncExternalStore(
    (cb) => {
      presenceListeners.add(cb)
      return () => {
        presenceListeners.delete(cb)
      }
    },
    () => presenceSnap.get(tableId) ?? NO_PRESENCE,
  )
}
// 我這支手機現在的電視狀態；table 為 null＝沒在播（不登記）。gameTableSync 聽到變動就 track／untrack
type MyTv = { table: string | null; player: string | null; tv: TvMark }
let mine: MyTv = { table: null, player: null, tv: 'playing' }
const mineListeners = new Set<() => void>()
export function setMyTv(table: string | null, player: string | null, tv: TvMark) {
  if (mine.table === table && mine.player === player && mine.tv === tv) return
  mine = { table, player, tv }
  mineListeners.forEach((f) => f())
}
export function clearMyTv(table: string) {
  if (mine.table === table) setMyTv(null, null, 'playing')
}
export const getMyTv = (): MyTv => mine
export function subscribeMyTv(cb: () => void): () => void {
  mineListeners.add(cb)
  return () => {
    mineListeners.delete(cb)
  }
}

export type ScoreRowT = GameTableData['scoreRows'][number]

export function isFilled(table: GameTableData, pid: string, row: ScoreRowT): boolean {
  return !!linkedResource(table, row) || table.scores[pid]?.[row.id] !== undefined
}

// 最後三分之一的項目（總項目少於 3 項時為空）
export function lateRows(table: GameTableData): ScoreRowT[] {
  const n = table.scoreRows.length
  if (n < 3) return []
  return table.scoreRows.slice(n - Math.ceil(n / 3))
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
