// 「行動」登記表（規則 213 ④）：哪一款遊戲有「我能做什麼」的行動清單，給初學者看。
// 放在 src\data\component\gameActions.ts。GameTable.tsx 只用 actionsOf() 判斷這款有沒有「行動」格；
// 畫面在 ActionsView.tsx。沒登記的遊戲，底部導覽就不顯示「行動」。
//
// 新增一款：①寫一份 xxxActions.ts（基本行動一行一項；有持有卡會給行動的，另寫 extraFrom）；②在下面 REGISTRY 加一行
// （key 要和資料庫 board_games.bggName 完全一致，和 holdables.ts、tableRoles.ts 同一個字串）。
// 中文是 AI 從快速上手整理的自譯摘要，一律標【待核對】，使用者看過才算定案（draft: true）。

import { LORENZO_ACTIONS } from './lorenzoActions'
import { RISING_SUN_ACTIONS } from './risingSunActions'
import { GAIA_PROJECT_ACTIONS } from './gaiaProjectActions'
import { SIDEREAL_CONFLUENCE_ACTIONS } from './siderealConfluenceActions'

export type ActionItem = {
  id: string
  name: string // 行動名稱
  brief: string // 一行：做什麼 → 得到什麼
  lines: string[] // 點開看的細節，一行一段
  src: string // 規則書頁碼
  needs?: string[] // 規則 210：需要這桌勾了哪個擴充或模組才顯示；沒寫＝基本版
  tag?: string // 小標（例如「進階規則」）
}

export type ActionsSpec = {
  bggName: string
  draft: boolean
  basic: ActionItem[]
  // 這位玩家持有的卡（項目 id → 張數）裡，哪些會給行動；沒有就不顯示「額外行動」區
  extraFrom?: (held: Record<string, number> | undefined) => ActionItem[]
}

const REGISTRY: Record<string, ActionsSpec> = {
  'Lorenzo il Magnifico: Big Box': LORENZO_ACTIONS,
  'Rising Sun': RISING_SUN_ACTIONS,
  'Gaia Project': GAIA_PROJECT_ACTIONS,
  'Sidereal Confluence': SIDEREAL_CONFLUENCE_ACTIONS,
}

export function actionsOf(bggName: string | null | undefined): ActionsSpec | null {
  if (!bggName) return null
  return REGISTRY[bggName] ?? null
}
