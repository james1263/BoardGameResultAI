import { cellValue, linkedResource, totalOf, type GameTableData } from './gameTable'
import { rowPoints } from './scoreSheet'

// 分數揭曉：某一個計分項目（一排）要所有在場玩家都填完，那一排才算「揭曉」。
// 揭曉前，別人的分數顯示「?」，總分、名次、賽馬、折線圖都只算已揭曉的排。
// 〔使用者決定 2026-12-08〕終局（記分板出現或結束這桌）一律全部揭曉。

export type ScoreRowT = GameTableData['scoreRows'][number]

export function isFilled(table: GameTableData, pid: string, row: ScoreRowT): boolean {
  return !!linkedResource(table, row) || table.scores[pid]?.[row.id] !== undefined
}

// 這一排還沒填的在場玩家 id
export function missingIds(table: GameTableData, row: ScoreRowT, liveIds: string[]): string[] {
  return liveIds.filter((id) => !isFilled(table, id, row))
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
