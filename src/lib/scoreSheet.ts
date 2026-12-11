import { supabase } from './supabase'
import { askConfirm } from './askConfirm'
import { askCompare } from './askCompare'
import type { TimerConfig, TimerMode } from './toolWorkspace'

// 範本（資料表 score_templates，只走函式）。同一張表放兩種工具的範本：
// resource＝資源計數器（count 計數、hold 持有）；score＝計分表（score 只算分）。
// tool 沒指定（舊資料、舊程式）一律視為 score。
// 持有（hold）的畫面還沒做，先保留型別。

export type ToolKind = 'resource' | 'score'
export type RowKind = 'count' | 'hold' | 'score'
// 歷史工具有四種：資源計數器、計分表、骰子（資料存在 diceRows）、倒數計時器（資料存在 timerConfig）
export type HistoryKind = ToolKind | 'dice' | 'timer'
export type DiceRow = { name: string; icon: string; count: number; faces: Array<{ label: string; qty: number }> }

export type SheetRow = {
  id: string
  name: string
  icon: string
  kind: RowKind
  sign: 1 | -1
  mult: number
  init: number
  // 計分表專用：取自資源計數器（資源名稱、每 per 個算 1 個單位）；沒設就是手動輸入
  from?: string
  per?: number
}

export type SheetTemplate = {
  id: string | null
  title: string
  bggName: string | null
  isOfficial: boolean
  isShared: boolean
  mine: boolean
  rows: SheetRow[]
  // 骰子範本（tool = dice）的資料；其他工具是 undefined
  diceRows?: DiceRow[]
  // 倒數計時器範本（tool = timer）的設定；其他工具是 undefined
  timerConfig?: TimerConfig
  tool?: HistoryKind
  // 使用統計與「臨時專屬工具」標記（由 get_score_template_stats 補上；舊資料沒有就是 undefined）
  useCount?: number
  lastUsedAt?: string | null
  createdAt?: string | null
  isTemp?: boolean
  // 不在遊戲庫的自訂名稱（每人最多 5 份）；有 bggName 時用 bggName
  customName?: string | null
}

export const TOOL_INFO: Record<ToolKind, { label: string; icon: string }> = {
  resource: { label: '資源計數器', icon: '📦' },
  score: { label: '計分表', icon: '🧮' },
}

export function toolOf(t: { tool?: string | null }): ToolKind {
  return t.tool === 'resource' ? 'resource' : 'score'
}

export function historyKindOf(t: { tool?: string | null }): HistoryKind {
  return t.tool === 'dice' ? 'dice' : t.tool === 'timer' ? 'timer' : toolOf(t)
}

export function parseDiceRows(raw: unknown): DiceRow[] {
  if (!Array.isArray(raw)) return []
  const out: DiceRow[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const r = item as Record<string, unknown>
    const faces: Array<{ label: string; qty: number }> = []
    if (Array.isArray(r.faces)) {
      for (const f of r.faces) {
        if (typeof f !== 'object' || f === null) continue
        const o = f as Record<string, unknown>
        const label = typeof o.label === 'string' ? o.label : ''
        if (!label) continue
        faces.push({ label: label.slice(0, 6), qty: Math.max(1, Math.min(20, Math.round(num(o.qty, 1)))) })
      }
    }
    if (faces.length === 0) continue
    out.push({
      name: typeof r.name === 'string' ? r.name.slice(0, 12) : '',
      icon: typeof r.icon === 'string' && r.icon ? r.icon : '🎲',
      count: Math.max(1, Math.min(10, Math.round(num(r.count, 1)))),
      faces,
    })
  }
  return out.slice(0, 8)
}

const TIMER_MODES: TimerMode[] = ['single', 'turn', 'pool', 'pool_byoyomi']

// 計時器存在 rows 的第 1 個元素；讀不懂（模式不對）回傳 null，數字超出範圍就夾回範圍內
export function parseTimerConfig(raw: unknown): TimerConfig | null {
  const first = Array.isArray(raw) ? raw[0] : raw
  if (typeof first !== 'object' || first === null) return null
  const r = first as Record<string, unknown>
  const mode = TIMER_MODES.find((m) => m === r.mode)
  if (!mode) return null
  const clamp = (v: unknown, lo: number, hi: number, d: number): number =>
    Math.max(lo, Math.min(hi, Math.round(num(v, d))))
  return {
    mode,
    singleSec: clamp(r.singleSec, 1, 10800, 180),
    turnSec: clamp(r.turnSec, 5, 3600, 60),
    poolSec: clamp(r.poolSec, 60, 14400, 1200),
    byoSec: clamp(r.byoSec, 5, 300, 30),
    periods: clamp(r.periods, 0, 10, 3),
  }
}

export const MAX_ROWS = 30
// 每人每款遊戲最多留幾份臨時專屬工具；同一款遊戲畫面上最多顯示幾份（官方不算）
export const MAX_TEMP_PER_USER = 3
export const MAX_TEMP_SHOWN = 5
export const MAX_VALUE = 9999

// 圖示一律用 2018 年（Emoji 11）以前的符號，電腦與舊手機都不會顯示成方框
export const ICONS: string[] = [
  '💰', '🥇', '🌲', '⛰️', '🌳', '🌾', '🍞', '🍺', '🐟', '🍎',
  '🔥', '💎', '⚔️', '🛡️', '🏹', '🏠', '🏰', '⛪', '🔨', '⚒️',
  '📜', '🃏', '🎲', '⭐', '🏆', '❤️', '⚡', '🚂', '🚢', '🧱',
  '🧪', '👑', '🔔', '🐎', '🌍', '🚀', '💡', '📦', '🧭', '🎯',
  // 彩色圓球（用 CSS 畫，不是表情符號，舊系統也不會變方框；存進資料庫的文字是 dot:顏色）
  'dot:white', 'dot:black', 'dot:red', 'dot:blue', 'dot:green', 'dot:yellow', 'dot:orange', 'dot:purple',
]

export type PresetItem = { name: string; icon: string }
export type PresetGroup = { label: string; items: PresetItem[] }

// 通用常用資源（依 BGG 前 300 名常見資源分類，不綁特定遊戲；名稱在所有分組中不重複）
// 遊戲專屬的資源與範本之後再做成綁定遊戲的官方範本
export const PRESET_GROUPS: PresetGroup[] = [
  {
    label: '貨幣與財富',
    items: [
      { name: '金幣', icon: '💰' },
      { name: '銀幣', icon: '🥈' },
      { name: '銅幣', icon: '🥉' },
      { name: '信用點', icon: '💳' },
      { name: '黃金', icon: '🥇' },
      { name: '寶石', icon: '💎' },
      { name: '水晶', icon: '🔮' },
    ],
  },
  {
    label: '建材與礦物',
    items: [
      { name: '木頭', icon: '🌳' },
      { name: '石頭', icon: '⛰️' },
      { name: '磚塊', icon: '🧱' },
      { name: '鐵', icon: '🔩' },
      { name: '鋼', icon: '⚙️' },
      { name: '煤炭', icon: '🌑' },
      { name: '礦石', icon: '⛏️' },
    ],
  },
  {
    label: '民生與農業',
    items: [
      { name: '食物', icon: '🍞' },
      { name: '小麥', icon: '🌾' },
      { name: '蔬菜', icon: '🥕' },
      { name: '肉', icon: '🍖' },
      { name: '水', icon: '💧' },
      { name: '布料', icon: '🧵' },
      { name: '羊毛', icon: '🧶' },
      { name: '香料', icon: '🌶️' },
      { name: '葡萄酒', icon: '🍷' },
      { name: '咖啡', icon: '☕' },
      { name: '糖', icon: '🍬' },
      { name: '菸草', icon: '🚬' },
    ],
  },
  {
    label: '牲畜',
    items: [
      { name: '綿羊', icon: '🐑' },
      { name: '牛', icon: '🐄' },
      { name: '豬', icon: '🐖' },
      { name: '馬', icon: '🐎' },
      { name: '雞', icon: '🐔' },
    ],
  },
  {
    label: '科幻與能量',
    items: [
      { name: '能源', icon: '⚡' },
      { name: '知識', icon: '💡' },
      { name: '科學', icon: '🧪' },
      { name: '燃料', icon: '🔥' },
      { name: '魔力', icon: '✨' },
      { name: '暗物質', icon: '🌌' },
    ],
  },
  {
    label: '抽象與無形',
    items: [
      { name: '影響力', icon: '📣' },
      { name: '聲望', icon: '🎖️' },
      { name: '軍力', icon: '⚔️' },
      { name: '行動點', icon: '⏳' },
      { name: '時間', icon: '🕒' },
      { name: '士氣', icon: '🚩' },
      { name: '幸福度', icon: '😊' },
    ],
  },
  {
    label: '特殊與百搭',
    items: [
      { name: '萬能資源', icon: '🌈' },
      { name: '工人', icon: '👷' },
      { name: '人口', icon: '👥' },
      { name: '米寶', icon: '♟️' },
    ],
  },
  {
    label: '顏色方塊',
    items: [
      { name: '白色', icon: 'dot:white' },
      { name: '黑色', icon: 'dot:black' },
      { name: '紅色', icon: 'dot:red' },
      { name: '藍色', icon: 'dot:blue' },
      { name: '綠色', icon: 'dot:green' },
      { name: '黃色', icon: 'dot:yellow' },
      { name: '橘色', icon: 'dot:orange' },
      { name: '紫色', icon: 'dot:purple' },
    ],
  },
]

export function newRowId(): string {
  return Math.random().toString(36).slice(2, 8)
}

export function rowPoints(row: SheetRow, value: number): number {
  return row.sign * row.mult * value
}

export function fmt(n: number): string {
  return String(Math.round(n * 100) / 100)
}

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback
}

export function parseRows(raw: unknown): SheetRow[] {
  if (!Array.isArray(raw)) return []
  const out: SheetRow[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const r = item as Record<string, unknown>
    const kind: RowKind = r.kind === 'hold' ? 'hold' : r.kind === 'score' ? 'score' : 'count'
    const row: SheetRow = {
      id: typeof r.id === 'string' && r.id ? r.id : newRowId(),
      name: typeof r.name === 'string' ? r.name : '',
      icon: typeof r.icon === 'string' && r.icon ? r.icon : '⭐',
      kind,
      sign: r.sign === -1 ? -1 : 1,
      mult: num(r.mult, 1),
      init: num(r.init, 0),
    }
    const from = typeof r.from === 'string' ? r.from.trim().slice(0, 20) : ''
    if (from) {
      row.from = from
      row.per = Math.max(1, Math.min(MAX_VALUE, Math.round(num(r.per, 1))))
    }
    out.push(row)
  }
  return out.slice(0, MAX_ROWS)
}

// ───────────── 資源計數器目前的數量（只放記憶體，同一次開小工具視窗期間共用） ─────────────
// 計分表的「取自資源」即時讀這裡；關掉小工具視窗或移除資源計數器就清掉。不存瀏覽器、不存資料庫。

export type ResourceSnapshot = {
  title: string
  players: Array<{ name: string; byName: Record<string, number> }>
}

let snapshot: ResourceSnapshot | null = null
const listeners = new Set<() => void>()

function emit(): void {
  listeners.forEach((fn) => fn())
}

// 計分表訂閱資源數量的變動（資源計數器每改一次，連動的計分列就跟著重算）
export function subscribeResourceSnapshot(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setResourceSnapshot(
  title: string,
  rows: SheetRow[],
  names: string[],
  values: Array<Record<string, number>>,
): void {
  snapshot = {
    title,
    players: names.map((name, p) => {
      const byName: Record<string, number> = {}
      for (const r of rows) byName[r.name.trim()] = values[p]?.[r.id] ?? 0
      return { name, byName }
    }),
  }
  emit()
}

export function getResourceSnapshot(): ResourceSnapshot | null {
  return snapshot
}

export function clearResourceSnapshot(): void {
  if (snapshot === null) return
  snapshot = null
  emit()
}

// 目前資源計數器裡有哪些資源名稱（給計分表設定「取自資源」時挑）
export function resourceNames(): string[] {
  const first = snapshot?.players[0]
  return first ? Object.keys(first.byName) : []
}

// 第 player 位玩家在資源計數器裡的數量換算成這一列的數字（每 per 個算 1，無條件捨去）；找不到回傳 null
export function pullAmount(row: SheetRow, player: number): number | null {
  if (!row.from || !snapshot) return null
  const p = snapshot.players[player]
  if (!p) return null
  const v = p.byName[row.from.trim()]
  if (v === undefined) return null
  const per = Math.max(1, row.per ?? 1)
  return Math.max(0, Math.min(MAX_VALUE, Math.floor(v / per)))
}

// 即時連動：none＝這一列沒有連動；missing＝連動的資源已不存在（改手動輸入）；ok＝目前換算出的數字
export type LiveAmount = { state: 'none' } | { state: 'missing' } | { state: 'ok'; value: number }

export function liveAmount(row: SheetRow, player: number): LiveAmount {
  if (!row.from) return { state: 'none' }
  const v = pullAmount(row, player)
  return v === null ? { state: 'missing' } : { state: 'ok', value: v }
}

type TemplateRpc = {
  out_id: string
  out_title: string
  out_bgg_name: string | null
  out_is_official: boolean
  out_is_shared: boolean
  out_mine: boolean
  out_rows: unknown
  out_tool?: string | null
  out_custom_name?: string | null
}

// 讀取失敗回傳 null（和「沒有範本」分開）。指定 tool 時只回傳該工具的範本。
export async function loadTemplates(tool?: HistoryKind): Promise<SheetTemplate[] | null> {
  const { data, error } = await supabase.rpc('get_score_templates')
  if (error) return null
  const stats = await loadStats()
  // 骰子與計時器範本資料格式不同：只有指定 tool = 'dice' 或 'timer' 才回傳；沒指定或指定其他工具一律不含這兩種
  const all = ((data ?? []) as TemplateRpc[]).map((t): SheetTemplate => {
    const st = stats.get(t.out_id)
    const isDice = t.out_tool === 'dice'
    const isTimer = t.out_tool === 'timer'
    return {
      id: t.out_id,
      title: t.out_title,
      bggName: t.out_bgg_name,
      customName: t.out_custom_name ?? null,
      isOfficial: t.out_is_official,
      isShared: t.out_is_shared,
      mine: t.out_mine,
      rows: isDice || isTimer ? [] : parseRows(t.out_rows),
      diceRows: isDice ? parseDiceRows(t.out_rows) : undefined,
      timerConfig: isTimer ? (parseTimerConfig(t.out_rows) ?? undefined) : undefined,
      tool: isDice ? 'dice' : isTimer ? 'timer' : t.out_tool === 'resource' ? 'resource' : 'score',
      useCount: st?.out_use_count ?? 0,
      lastUsedAt: st?.out_last_used_at ?? null,
      createdAt: st?.out_created_at ?? null,
      isTemp: st?.out_is_temp ?? false,
    }
  })
  if (tool === 'dice') return all.filter((t) => t.tool === 'dice')
  if (tool === 'timer') return all.filter((t) => t.tool === 'timer')
  const sheets = all.filter((t) => t.tool !== 'dice' && t.tool !== 'timer')
  return tool ? sheets.filter((t) => toolOf(t) === tool) : sheets
}

type StatRpc = {
  out_id: string
  out_use_count: number
  out_last_used_at: string | null
  out_is_temp: boolean
  out_created_at: string | null
}

// 使用統計讀不到就當沒有（範本照常可用，只是少了排序依據）
async function loadStats(): Promise<Map<string, StatRpc>> {
  const map = new Map<string, StatRpc>()
  const { data, error } = await supabase.rpc('get_score_template_stats')
  if (error) return map
  for (const r of (data ?? []) as StatRpc[]) map.set(r.out_id, r)
  return map
}

function stamp(t: SheetTemplate): number {
  const a = t.lastUsedAt ? Date.parse(t.lastUsedAt) : 0
  const b = t.createdAt ? Date.parse(t.createdAt) : 0
  return Math.max(Number.isFinite(a) ? a : 0, Number.isFinite(b) ? b : 0)
}

// 排序：官方優先 → 使用次數多 → 最近用過或最新建立
export function sortByPopularity(list: SheetTemplate[]): SheetTemplate[] {
  return [...list].sort(
    (a, b) =>
      Number(b.isOfficial) - Number(a.isOfficial) ||
      (b.useCount ?? 0) - (a.useCount ?? 0) ||
      stamp(b) - stamp(a),
  )
}

// 這款遊戲的範本：官方全部＋其他排序後前 MAX_TEMP_SHOWN 份；
// 別人分享、但排在後面的不顯示；自己的即使排在後面，仍留在 rest（我的表單）
export function splitByGame(
  list: SheetTemplate[],
  bgg: string | null | undefined,
): { game: SheetTemplate[]; rest: SheetTemplate[] } {
  if (!bgg) return { game: [], rest: list }
  const same = sortByPopularity(list.filter((t) => t.bggName === bgg))
  const official = same.filter((t) => t.isOfficial)
  const others = same.filter((t) => !t.isOfficial)
  const game = [...official, ...others.slice(0, MAX_TEMP_SHOWN)]
  const keep = new Set(game.map((t) => t.id))
  const hide = new Set(others.slice(MAX_TEMP_SHOWN).filter((t) => !t.mine).map((t) => t.id))
  return { game, rest: list.filter((t) => !keep.has(t.id) && !hide.has(t.id)) }
}

export const MAX_HISTORY_GAME = 5
export const MAX_HISTORY_FREE = 8

// 歷史設定怎麼列（小工具用）：
// 有選遊戲＝這款的官方專屬（全部、置頂，不占名額）＋這款最常用的 5 份；
// 沒選遊戲＝自己存的、不分遊戲，最常用的 8 份。排序沿用 sortByPopularity（使用次數 → 最近）。
export function historyView(
  list: SheetTemplate[],
  bgg: string | null | undefined,
): { official: SheetTemplate[]; top: SheetTemplate[] } {
  if (bgg) {
    const same = sortByPopularity(list.filter((t) => t.bggName === bgg))
    return {
      official: same.filter((t) => t.isOfficial),
      top: same.filter((t) => !t.isOfficial).slice(0, MAX_HISTORY_GAME),
    }
  }
  return {
    official: [],
    top: sortByPopularity(list.filter((t) => t.mine && !t.isOfficial)).slice(0, MAX_HISTORY_FREE),
  }
}

function explain(message: string): string {
  if (message.includes('template limit')) return '範本已達 20 份上限，請先刪掉不用的。'
  if (message.includes('custom') && message.includes('limit')) return '自訂名稱的工具已達 5 份上限，請先刪掉不用的。'
  if (message.includes('vip only')) return '只有 VIP 可以儲存範本。'
  if (message.includes('not signed in')) return '請先登入。'
  return '儲存失敗，請稍後再試。'
}

export async function saveTemplate(
  t: SheetTemplate,
): Promise<{ id: string | null; message: string }> {
  const { data, error } = await supabase.rpc('save_score_template', {
    p_id: t.id,
    p_title: t.title,
    p_bgg_name: t.bggName,
    p_rows: t.tool === 'dice' ? (t.diceRows ?? []) : t.tool === 'timer' ? (t.timerConfig ? [t.timerConfig] : []) : t.rows,
    p_shared: t.isShared,
    p_official: t.isOfficial,
    p_tool: historyKindOf(t),
    p_custom_name: t.bggName ? null : (t.customName?.trim() || null),
  })
  if (error) return { id: null, message: explain(error.message) }
  return { id: typeof data === 'string' ? data : null, message: '' }
}

export async function deleteTemplate(id: string): Promise<boolean> {
  const { error } = await supabase.rpc('delete_score_template', { p_id: id })
  return !error
}

// 使用一次 +1（失敗不影響使用）
export async function useTemplateOnce(id: string): Promise<void> {
  await supabase.rpc('use_score_template', { p_id: id })
}

async function markTemp(id: string): Promise<void> {
  await supabase.rpc('mark_score_template_temp', { p_id: id })
}

function leastUsed(list: SheetTemplate[]): SheetTemplate | undefined {
  return [...list].sort(
    (a, b) => (a.useCount ?? 0) - (b.useCount ?? 0) || stamp(a) - stamp(b),
  )[0]
}

// 儲存的完整流程（計分表編輯畫面與聚會開桌設定共用）：
// ①有指定遊戲、這份還沒綁遊戲 → 問要不要存成這款遊戲的專屬工具（askBind 為 false 就直接綁）
// ②綁遊戲時，自己在這款遊戲的臨時專屬工具已滿 MAX_TEMP_PER_USER 份 → 問要不要取代最久沒用的
// ③存檔，綁遊戲的標成臨時專屬工具
// ④新表單（askShare）存好後再問要不要分享給其他 VIP
export const MAX_GENERAL_PER_TOOL = 5

// 比對兩份工具的內容是不是一樣（忽略資料列 id）：一樣就不必叫使用者比較
function contentSig(t: SheetTemplate): string {
  return JSON.stringify([
    historyKindOf(t),
    t.rows.map((r) => [r.name.trim(), r.icon, r.kind, r.sign, r.mult, r.init, r.from?.trim() ?? '', r.per ?? 0]),
    t.diceRows ?? [],
    t.timerConfig ?? null,
  ])
}

export async function saveWithGame(o: {
  tpl: SheetTemplate
  gameBgg: string | null | undefined
  gameName: string
  all: SheetTemplate[]
  askBind: boolean
  askShare: boolean
}): Promise<{ tpl: SheetTemplate | null; message: string; skipped?: boolean }> {
  let bggName = o.tpl.bggName
  let bind = Boolean(o.gameBgg) && bggName === o.gameBgg
  if (o.gameBgg && !bind) {
    const yes = o.askBind
      ? await askConfirm(
          `要存成「${o.gameName || o.gameBgg}」的專屬工具嗎？之後開這款遊戲可以直接載入。`,
          { confirmText: '存成專屬', cancelText: '只存給自己' },
        )
      : true
    if (yes) {
      bind = true
      bggName = o.gameBgg
    }
  }
  const kind = historyKindOf(o.tpl)
  // 規則 150 ③：一款遊戲每人只有 1 份專屬工具。已有（而且內容不同）就先左右比較；
  // 選「保留以前的」＝不存，回傳 skipped，由呼叫端決定要不要照樣使用
  let replaced = false
  if (bind && bggName && !o.tpl.isOfficial) {
    const fresh = (await loadTemplates(kind)) ?? o.all
    const old = fresh.find(
      (t) => t.mine && !t.isOfficial && t.bggName === bggName && historyKindOf(t) === kind && t.id !== o.tpl.id,
    )
    if (old) {
      if (contentSig(old) !== contentSig({ ...o.tpl, bggName })) {
        const useNew = await askCompare(old, { ...o.tpl, bggName }, o.gameName || bggName)
        if (!useNew) return { tpl: null, message: '', skipped: true }
      }
      replaced = true
    }
  }
  // 一般工具（沒綁遊戲）每種工具最多 5 份：新存的已滿，問要不要取代最久沒用的
  if (!bggName && !o.tpl.id && !o.tpl.isOfficial) {
    const fresh = (await loadTemplates(kind)) ?? o.all
    const general = fresh.filter((t) => t.mine && !t.isOfficial && !t.bggName && historyKindOf(t) === kind)
    if (general.length >= MAX_GENERAL_PER_TOOL) {
      const victim = leastUsed(general)
      const ok = await askConfirm(
        `一般工具每種最多 ${MAX_GENERAL_PER_TOOL} 份，你已經滿了。要取代最久沒用的「${victim?.title ?? ''}」嗎？`,
        { confirmText: '取代', cancelText: '先不要', danger: true },
      )
      if (!ok) return { tpl: null, message: '還沒儲存：要先騰出一個名額。' }
      if (victim?.id) await deleteTemplate(victim.id)
    }
  }
  if (bind && o.gameBgg && !replaced) {
    const mine = o.all.filter(
      (t) =>
        t.mine &&
        t.isTemp &&
        t.bggName === o.gameBgg &&
        toolOf(t) === toolOf(o.tpl) &&
        t.id !== o.tpl.id,
    )
    if (mine.length >= MAX_TEMP_PER_USER) {
      const victim = leastUsed(mine)
      const ok = await askConfirm(
        `你在這款遊戲已有 ${MAX_TEMP_PER_USER} 份臨時專屬工具。要取代最久沒用的「${victim?.title ?? ''}」嗎？`,
        { confirmText: '取代', cancelText: '先不要', danger: true },
      )
      if (!ok) return { tpl: null, message: '還沒儲存：要先騰出一個名額。' }
      if (victim?.id) await deleteTemplate(victim.id)
    }
  }
  const res = await saveTemplate({ ...o.tpl, bggName })
  if (!res.id) return { tpl: null, message: res.message }
  if (bind) await markTemp(res.id)
  let saved: SheetTemplate = { ...o.tpl, id: res.id, bggName, isTemp: bind, mine: true }
  if (o.askShare && !saved.isShared) {
    const yes = await askConfirm('已儲存。要分享給其他 VIP 嗎？只分享表單，不含任何人填的數字。', {
      confirmText: '分享',
      cancelText: '只留給自己',
    })
    if (yes) {
      const again = await saveTemplate({ ...saved, isShared: true })
      if (again.id) saved = { ...saved, isShared: true }
    }
  }
  return { tpl: saved, message: '' }
}

// VIP 或管理者才能用範本（讀取失敗當成不是）
export async function checkVip(): Promise<boolean> {
  const [a, b] = await Promise.all([supabase.rpc('is_vip'), supabase.rpc('is_admin')])
  return a.data === true || b.data === true
}
