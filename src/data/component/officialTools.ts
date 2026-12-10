// 官方工具登記表（規則 147、138）：哪一款遊戲有哪些官方工具，以及怎麼取出可直接放進房間的列。
// 放在 src\data\component\officialTools.ts。建房「官方工具」頁、工具設定頁「套用官方」、管理中心「工具」分頁都讀這一份。
//
// 為什麼不用 import.meta.glob 自動讀：各款資料檔的匯出名稱與形狀不同（蓋亞依種族、羅倫佐依順位與擴充、
// Sidereal 依物種），所以每款明確寫一筆。新增一款官方工具時：①資料檔照 toolCoverage.ts 的命名放進本資料夾，
// ②toolCoverage.ts 的 PREFIX_TO_BGG 加一行，③在下面 OFFICIAL_TOOLS 加一筆。
//
// 第一版（2026-12-08，使用者「照建議」）：
//   ・只做資源（resource）與計分（score）；骰子（dice）只留位置，現在沒有任何一款登記，等有維京人等的骰子檔再接。
//   ・有角色相依起始值的（蓋亞種族、Sidereal 物種、羅倫佐順位與擴充）一律套標準值；進房選角色後重算之後另做。
//   ・套用時只複製 SheetRow 的欄位（id、name、icon、kind、sign、mult、init、from、per），
//     nameEn、note、src、phase 是資料檔專用欄位，這裡拿掉。
//   ・Sidereal 的計分項目有 from／per（取自資源列的名稱）；如果這桌沒有同時套用資源計數器，
//     那幾項會沒有資源可取，只能手動輸入〔未驗證：房間計分表遇到找不到的 from 時怎麼顯示〕。

import type { SheetRow } from '../../lib/scoreSheet'
import { gaiaResourceRows } from './gaiaProjectResources'
import { GAIA_SCORING_ROWS } from './gaiaProjectScoring'
import { lorenzoResourceRows } from './lorenzoResources'
import { LORENZO_SCORING_ROWS } from './lorenzoScoring'
import { SIDEREAL_CONFLUENCE_RESOURCES } from './siderealConfluenceResources'
import { SIDEREAL_CONFLUENCE_SCORING } from './siderealConfluenceScoring'

// 和資料庫 game_tables.official 允許的值一致（resource／score／dice）
export type OfficialKind = 'resource' | 'score' | 'dice'

export type OfficialTool = {
  // 要和資料庫 board_games.bggName 完全一致（和 toolCoverage.ts 的 PREFIX_TO_BGG 同一個字串）
  bggName: string
  resource?: () => SheetRow[]
  score?: () => SheetRow[]
  // 骰子組的格式等有真正的骰子檔再定；先留位置，型別先放寬
  dice?: () => unknown[]
  // 規則 206：起始資源依順位不同的資源列（rowId＝資源列 id；values(順位) 回該順位的起始值，沒有就回 null）
  seatStart?: { rowId: string; values: (seat: number) => number | null }[]
}

// 只留房間用得到的欄位；有 from／per 才帶
function toRow(r: SheetRow): SheetRow {
  const o: SheetRow = { id: r.id, name: r.name, icon: r.icon, kind: r.kind, sign: r.sign, mult: r.mult, init: r.init }
  if (r.from !== undefined) o.from = r.from
  if (r.per !== undefined) o.per = r.per
  return o
}

export const OFFICIAL_TOOLS: OfficialTool[] = [
  {
    bggName: 'Gaia Project',
    resource: () => gaiaResourceRows().map(toRow),
    score: () => GAIA_SCORING_ROWS.map(toRow),
  },
  {
    bggName: 'Lorenzo il Magnifico: Big Box',
    resource: () => lorenzoResourceRows().map(toRow),
    score: () => LORENZO_SCORING_ROWS.map(toRow),
    // 基本版起始錢：第 1～4 位 5／6／7／8 元（Houses 擴充另算，這裡先不處理）
    seatStart: [{ rowId: 'coin', values: (n) => [5, 6, 7, 8][n - 1] ?? null }],
  },
  {
    bggName: 'Sidereal Confluence',
    resource: () => SIDEREAL_CONFLUENCE_RESOURCES.map(toRow),
    score: () => SIDEREAL_CONFLUENCE_SCORING.map(toRow),
  },
]

export function getOfficialTool(bggName: string | null | undefined): OfficialTool | undefined {
  if (!bggName) return undefined
  return OFFICIAL_TOOLS.find((t) => t.bggName === bggName)
}

// 這款有哪幾種官方工具（建房「官方工具」頁只列這些；沒有就整頁跳過）
export function officialKinds(bggName: string | null | undefined): OfficialKind[] {
  const t = getOfficialTool(bggName)
  if (!t) return []
  const out: OfficialKind[] = []
  if (t.resource) out.push('resource')
  if (t.score) out.push('score')
  if (t.dice) out.push('dice')
  return out
}

// 取出要複製進 res_rows／score_rows 的列（每次回傳新陣列，不會改到資料檔）
export function officialRows(bggName: string | null | undefined, kind: 'resource' | 'score'): SheetRow[] {
  const t = getOfficialTool(bggName)
  const f = t ? t[kind] : undefined
  return f ? f() : []
}

// 規則 206：這款有沒有「依順位不同的起始資源」（有的話，有官方資源計數器的桌也要設定順位）
export function hasSeatStart(bggName: string | null | undefined): boolean {
  return (getOfficialTool(bggName)?.seatStart?.length ?? 0) > 0
}

// 順位確定後，這個順位該套用的起始值；cur＝這格現在的值（undefined＝沒人動過）。
// 只在「沒動過、或還是某個順位的標準值」時才回傳新值，玩家或管理者手動改過的數字不覆蓋。
export function seatStartValue(
  bggName: string | null | undefined,
  rowId: string,
  seat: number,
  cur: number | undefined,
): number | null {
  const spec = getOfficialTool(bggName)?.seatStart?.find((x) => x.rowId === rowId)
  if (!spec) return null
  const next = spec.values(seat)
  if (next === null) return null
  if (cur === undefined) return next
  const standard = [1, 2, 3, 4, 5].map((n) => spec.values(n))
  return standard.includes(cur) ? next : null
}
