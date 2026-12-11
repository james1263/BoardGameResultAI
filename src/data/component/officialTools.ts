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
import { GAIA_FACTIONS } from './gaiaProjectCards'
import { GAIA_BRAINSTONE_ROW, gaiaResourceRows } from './gaiaProjectResources'
import { GAIA_SCORING_ROWS } from './gaiaProjectScoring'
import { lorenzoResourceRows } from './lorenzoResources'
import { LORENZO_SCORING_ROWS, LORENZO_HOUSES_SCORING_ROWS } from './lorenzoScoring'
import { RISING_SUN_EXPANSION_NAMES } from './risingSunCards'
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
  // 規則 206：起始資源依順位不同的資源列（rowId＝資源列 id；values(順位, 擴充) 回該順位的起始值，沒有就回 null）
  // 規則 208：多帶「勾選的擴充 key 清單」，同一款有擴充時起始值可以不同；不看擴充的款式可以不寫第二個參數
  // 2026-12-11：選完角色（種族）後，這個角色的起始資源（資源列 id → 數字）；沒有資料的角色回 null（用標準值）。
  // 只在那位玩家的數字還是標準值（或上一個角色的起始值）時才套用，改過的不覆蓋（見 GameTable.tsx 的 chooseRole）
  roleStart?: (roleKey: string) => Record<string, number> | null
  seatStart?: { rowId: string; values: (seat: number, expansions?: string[]) => number | null }[]
  // 規則 208：這款有哪些擴充可勾（key 存進資料庫 game_tables.expansions；沒有擴充就不寫，也不會出現「擴充」步驟）
  expansions?: OfficialExpansion[]
  // 規則 210：這款有哪些模組可勾（預設不勾）；沒有擴充只有模組的款式也會出現「擴充與模組」這一步
  modules?: OfficialModule[]
  // 規則 208：開桌步驟清單，照順序問管理者；全部處理完才出現基礎資源。沒寫＝沒有這個流程，照舊直接出現資源
  startFlow?: StartStepDef[]
  // 規則 208：勾了擴充後的資源列（例如 Houses 要多一列特殊標記、木石起始 0）；沒寫＝一律用 resource() 那份
  resourceFor?: (expansions: string[]) => SheetRow[]
  // 同上，終局計分表：擴充專用的計分項目（沒寫＝用 score() 那份）。羅倫佐的 Houses 計分項目（Orsini 一列）已登記
  scoreFor?: (expansions: string[]) => SheetRow[]
}

export type OfficialExpansion = { key: string; name: string; hint?: string }
// 規則 210：模組（不是擴充盒、而是可選的玩法或機制，例如競標分配起始資源）。預設不勾；存進 game_tables.expansions 時 key 前面加 'module:'，
// 所以 needsAny、requirementMet、resourceFor、scoreFor 收到的清單裡，模組的 key 是 'module:xxx'（用 moduleKey('xxx') 取得）。
export type OfficialModule = { key: string; name: string; hint?: string }
export const MODULE_PREFIX = 'module:'
export function moduleKey(key: string): string {
  return MODULE_PREFIX + key
}

// 開桌步驟的種類（規則 208）：
//   expansion＝勾擴充（管理者一人決定）；seat＝順位（玩家各自選，沿用 GameSeats）；
//   role＝起始能力（玩家各自選，沿用 tableRoles.ts 的家族／氏族／種族／物種）
export type StartStepKind = 'expansion' | 'seat' | 'role'
export type StartStepDef = {
  kind: StartStepKind
  // 只有勾了這些擴充之一才出現這一步（沒寫＝一律出現）
  needsAny?: string[]
  // 畫面要不要顯示「略過」鈕（預設 true）
  skippable?: boolean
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
    // 2026-12-11：多一列智能石（利爪族），起始 0；選了利爪族由 roleStart 設成 1，換掉種族會設回 0。非利爪族的玩家這一列保持 0。
    resource: () => [...gaiaResourceRows().map(toRow), toRow({ ...GAIA_BRAINSTONE_ROW, init: 0 })],
    score: () => GAIA_SCORING_ROWS.map(toRow),
    // 規則 210（2026-12-11）：遺失艦隊只影響可選的種族（4 個新種族，勾了才出現，見 tableRoles.ts）。
    // 資源與計分表不用換：最終計分板塊那兩列是通用的名次分，遺失艦隊的 3 個新板塊在 gaiaProjectScoring.ts 的 GAIA_FINAL_TILES 供對照。
    // 各種族起始資源由 roleStart 在選種族後套用（GameTable.tsx 的 chooseRole）；4 個新種族的起始資源實物面板才有，資料檔沒有。
    expansions: [{ key: 'lostfleet', name: '遺失艦隊（The Lost Fleet）', hint: '4 個新種族：Tinkeroids、Darkanians、Moweyds、Space Giants；小行星與原行星兩種新星球' }],
    startFlow: [{ kind: 'expansion' }, { kind: 'role' }],
    // 14 個基本種族有起始資料（gaiaProjectCards.ts 的 start）；遺失艦隊 4 個新種族沒有（實物面板才有），回 null＝維持標準值。智能石只有利爪族是 1
    roleStart: (key) => {
      const f = GAIA_FACTIONS.find((x) => x.id === key)
      if (!f?.start) return null
      return { brainstone: 0, ...Object.fromEntries(gaiaResourceRows(key).map((r) => [r.id, r.init])) }
    },
  },
  {
    bggName: 'Lorenzo il Magnifico: Big Box',
    resource: () => lorenzoResourceRows().map(toRow),
    score: () => LORENZO_SCORING_ROWS.map(toRow),
    // 規則 208：擴充只確定 Houses 一個（其他擴充的清單還沒拿到，之後在這裡加一行）
    // 預設全部勾選（使用者決定 2026-12-11）；key 只是存進資料庫的代號。
    // 帕奇的陰謀（規則書第 21、24 頁）：發展卡、4 張領袖、2 個家族板塊，不改起始資源，也沒有新的計分列
    expansions: [
      { key: 'houses', name: '文藝復興之家族榮光', hint: '多一列特殊標記；木石起始 0、起始錢 0～4（2～5 人適用）；僕人 3，家族拍賣得到的資源請開桌後自己加（規則 210）' },
      { key: 'pazzi', name: '帕奇的陰謀' },
      { key: 'leaders', name: '領袖促銷卡' },
    ],
    // 規則 208：擴充 → 順位 → 起始能力（家族，見 tableRoles.ts；使用者確認只有 Houses 才有家族）→ 處理完才出現基礎資源。
    startFlow: [{ kind: 'expansion' }, { kind: 'seat' }, { kind: 'role', needsAny: ['houses'] }],
    // 勾 Houses：木、石起始 0、多一列特殊標記（lorenzoResources.ts 已處理）；起始錢另由 seatStart 依順位寫入
    resourceFor: (exp) => lorenzoResourceRows({ houses: exp.includes('houses') }).map(toRow),
    // 規則 209、210：勾 Houses 才多 Orsini 套組分一列（插在逐出教會扣分之前）；沒勾＝基本版那份
    scoreFor: (exp) => {
      const base = LORENZO_SCORING_ROWS.map(toRow)
      if (!exp.includes('houses')) return base
      const extra = LORENZO_HOUSES_SCORING_ROWS.map(toRow)
      const i = base.findIndex((r) => r.id === 'excomm-penalty')
      return i < 0 ? [...base, ...extra] : [...base.slice(0, i), ...extra, ...base.slice(i)]
    },
    // 起始錢：基本版第 1～4 位 5／6／7／8 元；Houses 第 1～5 位 0／1／2／3／4 元（規則書第 16 頁，2～5 人適用）。
    // Houses 的木石 0、僕人 3、特殊標記一列由 resourceFor 的資源列處理（init 已是對的），不用在這裡寫。
    seatStart: [
      {
        rowId: 'coin',
        values: (n, exp = []) => (exp.includes('houses') ? [0, 1, 2, 3, 4] : [5, 6, 7, 8])[n - 1] ?? null,
      },
    ],
  },
  {
    bggName: 'Sidereal Confluence',
    resource: () => SIDEREAL_CONFLUENCE_RESOURCES.map(toRow),
    score: () => SIDEREAL_CONFLUENCE_SCORING.map(toRow),
    // 規則 210（2026-12-11 使用者決定）：使用者沒有 Bifurcation，也不確定它是不是這款唯一的擴充，所以登記成「模組」（預設不勾）；勾了才能選 9 個擴充派系。
    // 模組 key 存進資料庫時是 'module:bifurcation'，tableRoles.ts 的 needs 也用這個字串。擴充清單先留空，確認有哪些擴充再補。
    modules: [{ key: 'bifurcation', name: 'Bifurcation 擴充派系（分歧）【待核對】', hint: '9 個擴充派系，與同名物種的基本派系擇一；沒有這個擴充就不要勾' }],
    // 同時進行的交易遊戲沒有順位，所以只問擴充與物種
    startFlow: [{ kind: 'expansion' }, { kind: 'role' }],
  },
  {
    // 規則 210（2026-12-11）：旭日戰魂。目前沒有官方資源計數器與計分表，只登記擴充、模組與起始能力（氏族）。
    bggName: 'Rising Sun',
    expansions: [
      { key: 'dynasty', name: RISING_SUN_EXPANSION_NAMES.dynasty, hint: '烈日與偃月氏族、福神、船組卡（最多 6 人）' },
      { key: 'kami', name: RISING_SUN_EXPANSION_NAMES.kami, hint: '山組卡與七位神靈' },
      { key: 'monster', name: RISING_SUN_EXPANSION_NAMES.monster, hint: '額外妖怪卡（與大名秘盒的卡尚未逐張分開）' },
      { key: 'daimyo', name: RISING_SUN_EXPANSION_NAMES.daimyo, hint: '天狐氏族〔未驗證〕與額外大名相關卡（與妖怪來襲的卡尚未逐張分開）' },
      { key: 'tower', name: RISING_SUN_EXPANSION_NAMES.tower, hint: '塔組季節卡' },
    ],
    // 特殊遊戲模式說明紙（RSU-KS06）；預設不勾，勾了只是記錄這桌有玩，快速複習有規則
    modules: [
      { key: 'ninja', name: '旭日忍者（Ninjas）', hint: '每季秘密選一個省份，可殺該省份 2 個單位' },
      { key: 'ichiko', name: '市子（Ichiko）【待核對譯名】', hint: '每季預測某省份戰鬥的勝者，猜中可搶走戰爭標記' },
      { key: 'merciful', name: '慈悲征服（Merciful Conquest）', hint: '指定省份的戰鬥勝者得 VP、敗者單位不被殺' },
    ],
    startFlow: [{ kind: 'expansion' }, { kind: 'role' }],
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

// ───────────── 規則 208：開桌步驟流程 ─────────────
// 有官方資源計數器、且登記了 startFlow 的款式：開桌後依序問管理者（擴充 → 順位 → 起始能力），
// 全部處理完才出現基礎資源。每一步的畫面（第③批）只需要問這幾個函式，不用知道是哪一款。
// 步驟進度不另存欄位，由資料庫現有欄位推出來：
//   expansion 做完＝game_tables.expansions 不是 null（null＝還沒問過，[]＝問過、一個都沒勾）
//   seat 做完＝順位已確定（seatInfo.done）
//   最後一步沒有自己的完成欄位：管理者按它的「下一步」＝一次寫入起始資源並把 start_done 設成 true
// 舊桌子 start_done 預設 true，所以一律視為流程已完成、資源照舊顯示。

export function expansionsOf(bggName: string | null | undefined): OfficialExpansion[] {
  return getOfficialTool(bggName)?.expansions ?? []
}

// 規則 210：這款的模組清單（key 是沒加前綴的原名；存進資料庫要用 moduleKey）
export function modulesOf(bggName: string | null | undefined): OfficialModule[] {
  return getOfficialTool(bggName)?.modules ?? []
}

// 規則 210：某項資料（卡、資源列、計分項目、步驟）標了「需要哪個擴充或模組」，這桌有沒有達成。
// needs 沒寫或空陣列＝基本版，一律要；寫了就是「勾了其中任何一個」才要（模組 key 要寫 'module:xxx'）。
export function requirementMet(needs: string[] | undefined, selected: string[] | null | undefined): boolean {
  if (!needs || needs.length === 0) return true
  const sel = selected ?? []
  return needs.some((k) => sel.includes(k))
}

// 這款有沒有開桌步驟流程（沒有就照舊：官方資源直接出現）
export function hasStartFlow(bggName: string | null | undefined): boolean {
  return (getOfficialTool(bggName)?.startFlow?.length ?? 0) > 0
}

// 只留這款登記過的擴充 key、照登記順序排；寫進資料庫前先過一次
// 規則 210：擴充在前、模組（module: 前綴）在後
export function normalizeExpansions(bggName: string | null | undefined, keys: string[]): string[] {
  const exps = expansionsOf(bggName)
    .map((e) => e.key)
    .filter((k) => keys.includes(k))
  const mods = modulesOf(bggName)
    .map((m) => moduleKey(m.key))
    .filter((k) => keys.includes(k))
  return [...exps, ...mods]
}

// 依勾選的擴充算出這桌實際要走的步驟（沒有擴充可勾的款式不會有 expansion 步；needsAny 沒達成的步驟拿掉）
export function startSteps(bggName: string | null | undefined, expansions: string[]): StartStepDef[] {
  const t = getOfficialTool(bggName)
  if (!t?.startFlow) return []
  return t.startFlow.filter((s) => {
    // 規則 210：擴充與模組都沒有才整步略過
    if (s.kind === 'expansion' && expansionsOf(bggName).length === 0 && modulesOf(bggName).length === 0) return false
    if (s.needsAny && !s.needsAny.some((k) => expansions.includes(k))) return false
    return true
  })
}

export type StartState = {
  expansions: string[] | null // game_tables.expansions
  seatDone: boolean // seatInfo?.done === true
  startDone: boolean // game_tables.start_done
}

export type StartProgress = {
  steps: StartStepDef[]
  index: number // 目前第幾步（0 起算）；全部完成＝steps.length
  current: StartStepDef | null
  isLast: boolean // 目前這步是最後一步（按它的「下一步」＝寫入起始資源並結束流程）
  resourcesReady: boolean // true＝可以顯示基礎資源
}

// skipped＝管理者這支手機按過「略過」的步驟（只對「不是最後一步」有意義；最後一步按略過等於直接結束流程）
export function startProgress(
  bggName: string | null | undefined,
  st: StartState,
  skipped: ReadonlySet<StartStepKind> = new Set(),
): StartProgress {
  const steps = startSteps(bggName, st.expansions ?? [])
  if (!hasStartFlow(bggName) || steps.length === 0 || st.startDone) {
    return { steps, index: steps.length, current: null, isLast: false, resourcesReady: true }
  }
  const last = steps.length - 1
  let index = last
  for (let i = 0; i < last; i++) {
    const kind = steps[i].kind
    const done = kind === 'expansion' ? st.expansions !== null : st.seatDone
    if (!done && !skipped.has(kind)) {
      index = i
      break
    }
  }
  return { steps, index, current: steps[index], isLast: index === last, resourcesReady: false }
}

// 結束流程時要寫給某位玩家的起始資源（資源列 id → 數字）。只含「依順位／擴充不同」的列，
// 其他列保持資料檔的 init；沒順位（略過或沒綁帳號）回空物件，那位玩家全部用 init。
export function startResourceValues(
  bggName: string | null | undefined,
  expansions: string[],
  seat: number | null,
): Record<string, number> {
  const out: Record<string, number> = {}
  if (seat === null) return out
  for (const spec of getOfficialTool(bggName)?.seatStart ?? []) {
    const v = spec.values(seat, expansions)
    if (v !== null) out[spec.rowId] = v
  }
  return out
}

// 選完角色（種族）後要寫的起始資源；這款沒登記或這個角色沒資料回 null
export function roleStartValues(bggName: string | null | undefined, roleKey: string): Record<string, number> | null {
  return getOfficialTool(bggName)?.roleStart?.(roleKey) ?? null
}

// 規則 208：勾了擴充後要換掉的資源列；沒勾擴充或這款沒登記就回 null（＝維持原本的列）
export function startRows(bggName: string | null | undefined, expansions: string[]): SheetRow[] | null {
  const t = getOfficialTool(bggName)
  if (!t?.resourceFor || expansions.length === 0) return null
  return t.resourceFor(expansions)
}

// 規則 208：勾了擴充後要換掉的計分表列；沒勾擴充或這款沒登記 scoreFor 就回 null（＝維持原本的列）
export function startScoreRows(bggName: string | null | undefined, expansions: string[]): SheetRow[] | null {
  const t = getOfficialTool(bggName)
  if (!t?.scoreFor || expansions.length === 0) return null
  return t.scoreFor(expansions)
}

// 規則 208：要不要出現「選角色／家族」的跳出視窗。
// 有登記開桌流程的款式：只有這桌勾了 role 步驟要求的擴充才有；已經有人選過的舊桌子照舊保留
export function roleAvailable(bggName: string | null | undefined, expansions: string[], anyRoleChosen: boolean): boolean {
  const step = getOfficialTool(bggName)?.startFlow?.find((x) => x.kind === 'role')
  if (!step) return true
  if (anyRoleChosen) return true
  return !step.needsAny || step.needsAny.some((k) => expansions.includes(k))
}
