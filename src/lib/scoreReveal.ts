import { cellValue, linkedResource, totalOf, type GameTableData } from './gameTable'
import { rowPoints } from './scoreSheet'

// 分數揭曉：某一個計分項目（一排）要所有在場玩家都填完，那一排才算「揭曉」。
// 揭曉前，別人的分數顯示「?」，總分、名次、賽馬、折線圖都只算已揭曉的排。
// 〔使用者決定 2026-12-08〕終局（記分板出現或結束這桌）一律全部揭曉。
// 〔使用者決定 2026-12-09〕計分項目的「最後三分之一」要等所有在場玩家把這幾項都填完才一起揭曉（中途別人看到「?」，賽馬、折線圖、總分也都不算）。
// 〔AI 預設，使用者未指定〕三分之一的項目數＝總項目數 ÷ 3 四捨五入（至少 1 項）；總項目少於 3 項時不適用。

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
  const group = late.some((r) => r.id === row.id) ? late : [row]
  return liveIds.filter((id) => !group.every((r) => isFilled(table, id, r)))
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
