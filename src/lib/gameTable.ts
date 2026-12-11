import { MAX_VALUE, parseRows, rowPoints, type SheetRow } from './scoreSheet'
import { hasSeatStart, startProgress, type OfficialKind, type StartProgress, type StartStepKind } from '../data/component/officialTools'

// 聚會房間「遊戲桌」的資料結構與計算（4b-1 同步版）
// 桌子、玩家、數字都存在資料庫（見 gameTableSync.ts），多支手機即時看到同一桌。
// 這支手機的瀏覽器只留三樣東西：離場名單、還沒開始的設定草稿、骰子（骰子不同步）。
// 每桌有自己的遊戲、玩家、要用的工具（資源計數器、計分表、骰子、計時器）。

export type TableTool = 'resource' | 'score' | 'dice' | 'timer' | 'round'

export const ALL_TOOLS: TableTool[] = ['resource', 'score', 'dice', 'timer', 'round']

// 圖示一律用 Emoji 11（2018）以前的符號
export const TOOL_INFO: Record<TableTool, { label: string; icon: string; hint: string }> = {
  resource: { label: '資源計數器', icon: '📦', hint: '記每個人的資源數量' },
  score: { label: '計分表', icon: '🧮', hint: '終局算分、看排名' },
  dice: { label: '骰子', icon: '🎲', hint: '多組自訂骰面（骰子組存在這支手機，擲出結果同步）' },
  timer: { label: '計時器', icon: '⏳', hint: '輪流計時（同步）' },
  round: { label: '回合計數器', icon: '🔄', hint: '結束回合提醒下一位、倒數回合（同步）' },
}

export const MAX_PLAYERS = 12
export const MAX_DICE_GROUPS = 8
export const MAX_FACES = 20
export const MAX_DICE = 10
export const MAX_LABEL = 6

// userId：這一格綁定的出席者帳號（綁定的人可以自己改自己的數字）；訪客沒有帳號就是 null
export type TablePlayer = { id: string; name: string; left: boolean; userId: string | null; sort: number; roleKey?: string | null }
export type DiceFace = { label: string; qty: number }
export type DiceGroup = {
  id: string
  name: string
  count: number
  faces: DiceFace[]
  results: string[]
  icon?: string
}
export type ValueMap = Record<string, Record<string, number>>

// 6-2 起始玩家與順位：open＝管理者已開始選順位、done＝管理者已確定；start＝爬梯子抽出的起始玩家格 id（沒抽＝null）；
// picks＝玩家格 id → 順位數字（起始玩家固定 1）
export type SeatInfo = { open: boolean; done: boolean; start: string | null; picks: Record<string, number> }

export type GameTableData = {
  id: string
  title: string
  bggName: string | null
  createdAt: number
  phase: 'setup' | 'play'
  closed: boolean
  tools: TableTool[]
  disabled: TableTool[]
  players: TablePlayer[]
  resRows: SheetRow[]
  scoreRows: SheetRow[]
  res: ValueMap
  scores: ValueMap
  holdings: ValueMap
  holdSets: string[]
  // 這桌套用了哪些官方工具（資料庫 game_tables.official；套用的資源／計分列已複製進 resRows／scoreRows）
  official: OfficialKind[]
  // 倒數回合：roundsLeft＝還剩幾回合（null＝沒設定）；finalAt＝終局時間（毫秒，null＝還沒到）
  roundsLeft?: number | null
  finalAt?: number | null
  // 回合計數器：turnOrder＝玩家格 id 依輪流順序（空＝還沒設定）；turnIdx＝目前輪到第幾位（0 起算）；
  // roundNo＝第幾回合；turnSeq＝每換一次人 +1（手機靠它知道「輪到你了」）
  turnOrder?: string[]
  turnIdx?: number
  roundNo?: number
  turnSeq?: number
  seatInfo?: SeatInfo | null
  // 規則 208 開桌流程：expansions＝勾的擴充 key（null＝還沒問過、[]＝問過沒勾）；startDone＝流程已結束（舊桌子預設 true）
  expansions?: string[] | null
  startDone?: boolean
}

// ───────────── 這支手機自己留的資料 ─────────────

export type DraftPlayer = { id: string; name: string; userId: string | null }
// 開桌設定做到一半的草稿：按「開始這桌」才會真的寫進資料庫
export type Draft = {
  title: string
  bggName: string | null
  tools: TableTool[]
  players: DraftPlayer[]
  resRows: SheetRow[]
  scoreRows: SheetRow[]
  // 新增聚會精靈設好的骰子組：開桌（按「開始這桌」）時搬到這桌的骰子盒
  dice?: DiceGroup[]
  // true＝這份草稿的工具設定來自「預設工具」（新增聚會時設好的），開桌設定會跳過資源／計分步驟
  preset?: boolean
  // 建桌時要套用的官方工具（開桌設定的「官方工具」頁勾的）；對應的資源／計分列已放進 resRows／scoreRows
  official?: OfficialKind[]
}
// 預設工具：新增聚會時設好的工具與內容，留在這支手機，之後每開一桌都從它開始
export type Preset = { tools: TableTool[]; resRows: SheetRow[]; scoreRows: SheetRow[]; dice?: DiceGroup[] }
// pick：這次要擲的組合（骰子組 id → 顆數），可混搭多組
export type DiceBox = { groups: DiceGroup[]; log: string[]; pick?: Record<string, number> }
export type LocalStore = {
  v: 2
  left: string[]
  draft: Draft | null
  // 切換到別款遊戲設定時，這款還沒開桌的草稿先收在這裡（遊戲 bggName → 草稿），回來時接著設
  drafts?: Record<string, Draft>
  preset: Preset | null
  dice: Record<string, DiceBox>
}

const KEY = 'boardgame-room-local|'

export function emptyStore(): LocalStore {
  return { v: 2, left: [], draft: null, preset: null, dice: {} }
}

export function emptyDice(): DiceBox {
  return { groups: [], log: [], pick: {} }
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 8)
}

export function newDraft(): Draft {
  return { title: '', bggName: null, tools: ['resource', 'score'], players: [], resRows: [], scoreRows: [] }
}

function cleanDiceGroups(raw: unknown): DiceGroup[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: DiceGroup[] = []
  for (const g of raw) {
    if (typeof g !== 'object' || g === null) continue
    const x = g as Partial<DiceGroup>
    if (!Array.isArray(x.faces)) continue
    const faces = x.faces
      .filter((f) => f && typeof f.label === 'string' && typeof f.qty === 'number')
      .slice(0, MAX_FACES)
    if (faces.length === 0) continue
    out.push({
      id: typeof x.id === 'string' && x.id ? x.id : uid(),
      name: typeof x.name === 'string' ? x.name : '',
      count: typeof x.count === 'number' ? Math.max(1, Math.min(MAX_DICE, Math.round(x.count))) : 1,
      faces,
      results: [],
      ...(typeof x.icon === 'string' ? { icon: x.icon } : {}),
    })
  }
  return out.slice(0, MAX_DICE_GROUPS)
}

export function cleanDraft(raw: unknown): Draft | null {
  if (typeof raw !== 'object' || raw === null) return null
  const d = raw as Partial<Draft>
  if (!Array.isArray(d.players) || !Array.isArray(d.tools)) return null
  const players: DraftPlayer[] = []
  for (const p of d.players) {
    if (typeof p !== 'object' || p === null || typeof p.name !== 'string') continue
    players.push({
      id: typeof p.id === 'string' && p.id ? p.id : uid(),
      name: p.name,
      userId: typeof p.userId === 'string' ? p.userId : null,
    })
  }
  return {
    title: typeof d.title === 'string' ? d.title : '',
    bggName: typeof d.bggName === 'string' ? d.bggName : null,
    tools: d.tools.filter((x): x is TableTool => ALL_TOOLS.includes(x as TableTool)),
    players,
    resRows: parseRows(d.resRows),
    scoreRows: parseRows(d.scoreRows),
    dice: cleanDiceGroups(d.dice),
    ...(d.preset === true ? { preset: true } : {}),
  }
}

function cleanPreset(raw: unknown): Preset | null {
  if (typeof raw !== 'object' || raw === null) return null
  const p = raw as Partial<Preset>
  if (!Array.isArray(p.tools)) return null
  const preset: Preset = {
    tools: p.tools.filter((x): x is TableTool => ALL_TOOLS.includes(x as TableTool)),
    resRows: parseRows(p.resRows),
    scoreRows: parseRows(p.scoreRows),
    dice: cleanDiceGroups(p.dice),
  }
  return hasConfig(preset) ? preset : null
}

// 草稿或預設裡有沒有設定過內容（資源列、計分列、骰子）
export function hasConfig(x: { resRows: SheetRow[]; scoreRows: SheetRow[]; dice?: DiceGroup[] }): boolean {
  return x.resRows.length > 0 || x.scoreRows.length > 0 || (x.dice?.length ?? 0) > 0
}

// 草稿裡已勾選、但還沒設定內容的工具（確認畫面用紅字「未設定」；成員端「協助設定」鈕也依它決定要不要出現）
// 計時器沒有設定內容（進桌後才設定），所以不算在內
export function unsetTools(d: { tools: TableTool[]; resRows: SheetRow[]; scoreRows: SheetRow[]; dice?: DiceGroup[] }): TableTool[] {
  return d.tools.filter((tool) => {
    if (tool === 'resource') return d.resRows.length === 0
    if (tool === 'score') return d.scoreRows.length === 0
    if (tool === 'dice') return (d.dice?.length ?? 0) === 0
    return false
  })
}

// 回合計數器：有勾選、沒停用、而且管理者已設定玩家順序，才算開著
export function roundOn(t: GameTableData): boolean {
  return toolActive(t, 'round') && (t.turnOrder?.length ?? 0) > 0
}

// 現在輪到的玩家格（沒開回合計數器回 null）
export function currentTurnPlayer(t: GameTableData): TablePlayer | null {
  const order = t.turnOrder ?? []
  if (order.length === 0) return null
  const id = order[t.turnIdx ?? 0]
  return t.players.find((p) => p.id === id) ?? null
}

// 要不要走「起始玩家與順位」流程：桌子進行中、沒終局，而且有勾回合計數器或計時器（沒停用）
export function seatNeeded(t: GameTableData): boolean {
  if (t.phase !== 'play' || t.closed || t.finalAt != null) return false
  // 規則 206：有官方資源計數器、且起始資源依順位不同的桌（如羅倫佐）也要設定順位
  const seatRes = t.official.includes('resource') && toolActive(t, 'resource') && hasSeatStart(t.bggName)
  return toolActive(t, 'round') || toolActive(t, 'timer') || seatRes
}

// 規則 208：這桌開桌步驟目前走到哪（沒有官方資源計數器、沒登記流程、或舊桌子＝直接 resourcesReady）
export function tableStartProgress(t: GameTableData, skipped?: ReadonlySet<StartStepKind>): StartProgress {
  if (!t.official.includes('resource') || !toolActive(t, 'resource')) {
    return { steps: [], index: 0, current: null, isLast: false, resourcesReady: true }
  }
  return startProgress(
    t.bggName,
    { expansions: t.expansions ?? null, seatDone: t.seatInfo?.done === true, startDone: t.startDone !== false },
    skipped,
  )
}

// 順位確定後，這個玩家格的順位數字（沒確定回 null）
export function seatNo(t: GameTableData, pid: string): number | null {
  return t.seatInfo?.done ? (t.seatInfo.picks[pid] ?? null) : null
}

// 順位確定後的玩家格 id（由 1 號排起）；沒確定回空陣列
export function seatOrderIds(t: GameTableData): string[] {
  if (!t.seatInfo?.done) return []
  const picks = t.seatInfo.picks
  return t.players
    .filter((p) => p.userId && picks[p.id] != null)
    .sort((a, b) => (picks[a.id] ?? 0) - (picks[b.id] ?? 0))
    .map((p) => p.id)
}

// 畫面顯示順序（規則 70）：自己置頂，接著是自己的下一順位、再下一順位（環狀）。
// 順位已確定用順位；否則用回合計數器的順序；都沒有就照玩家格順序。沒綁帳號、不在順序裡的玩家接在最後。
// 只換畫面顯示順序，資料仍依玩家格 id 存。
export function tableViewOrder(t: GameTableData, myId: string | null): TablePlayer[] {
  const seatIds = seatOrderIds(t)
  const baseIds = seatIds.length > 0 ? seatIds : (t.turnOrder ?? [])
  const byId = new Map(t.players.map((p) => [p.id, p]))
  const ringed = baseIds.map((id) => byId.get(id)).filter((p): p is TablePlayer => !!p)
  const inRing = new Set(ringed.map((p) => p.id))
  const rest = t.players.filter((p) => !inRing.has(p.id))
  const ring = ringed.length > 0 ? ringed : rest
  const tail = ringed.length > 0 ? rest : []
  const at = myId === null ? -1 : ring.findIndex((p) => p.userId === myId)
  const rotated = at > 0 ? [...ring.slice(at), ...ring.slice(0, at)] : ring
  const list = [...rotated, ...tail]
  const mi = myId === null ? -1 : list.findIndex((p) => p.userId === myId)
  if (mi > 0) {
    const me = list[mi] as TablePlayer
    return [me, ...list.slice(0, mi), ...list.slice(mi + 1)]
  }
  return list
}

// 同上，但換成帳號 id（計時器的順序用帳號）
export function seatOrderUserIds(t: GameTableData): string[] {
  const ids = seatOrderIds(t)
  return ids.map((id) => t.players.find((p) => p.id === id)?.userId).filter((x): x is string => !!x)
}

export function presetOf(d: Draft): Preset {
  return { tools: [...d.tools], resRows: d.resRows, scoreRows: d.scoreRows, dice: d.dice }
}

// 用預設工具開一份新草稿（骰子組換新 id、結果清空）；game 為 null＝其他遊戲，名稱之後自己輸入
export function draftFromPreset(p: Preset | null, game: { b: string; name: string } | null): Draft {
  const base = newDraft()
  const head = game ? { bggName: game.b, title: game.name } : {}
  if (!p) return { ...base, ...head }
  return {
    ...base,
    ...head,
    tools: p.tools.length > 0 ? [...p.tools] : base.tools,
    resRows: p.resRows.map((r) => ({ ...r })),
    scoreRows: p.scoreRows.map((r) => ({ ...r })),
    dice: p.dice?.map((g) => ({ ...g, id: uid(), results: [] })),
    preset: true,
  }
}

function cleanPick(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (typeof raw !== 'object' || raw === null) return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(MAX_DICE, Math.round(v))
  }
  return out
}

export function loadStore(gatheringId: string): LocalStore {
  try {
    const raw = window.localStorage.getItem(KEY + gatheringId)
    if (!raw) return emptyStore()
    const data = JSON.parse(raw) as Partial<LocalStore>
    if (data.v !== 2) return emptyStore()
    const dice: Record<string, DiceBox> = {}
    if (data.dice && typeof data.dice === 'object') {
      for (const [id, box] of Object.entries(data.dice)) {
        if (box && Array.isArray(box.groups)) {
          dice[id] = {
            groups: box.groups,
            log: Array.isArray(box.log) ? box.log.filter((x) => typeof x === 'string') : [],
            pick: cleanPick(box.pick),
          }
        }
      }
    }
    const drafts: Record<string, Draft> = {}
    if (data.drafts && typeof data.drafts === 'object') {
      for (const [name, raw] of Object.entries(data.drafts)) {
        const d = cleanDraft(raw)
        if (d) drafts[name] = d
      }
    }
    return {
      v: 2,
      left: Array.isArray(data.left) ? data.left.filter((x) => typeof x === 'string') : [],
      draft: cleanDraft(data.draft),
      drafts,
      preset: cleanPreset(data.preset),
      dice,
    }
  } catch {
    return emptyStore()
  }
}

export function saveStore(gatheringId: string, store: LocalStore): void {
  try {
    window.localStorage.setItem(KEY + gatheringId, JSON.stringify(store))
  } catch {
    // 空間不足或被瀏覽器擋住：這次就不保留，不影響使用
  }
}

// ───────────── 數字與計分 ─────────────

export function clampValue(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(MAX_VALUE, Math.round(n)))
}

export function toolActive(t: GameTableData, tool: TableTool): boolean {
  return t.tools.includes(tool) && !t.disabled.includes(tool)
}

// 資源這一格的數字：資料庫沒有記錄就是「起始數量」（不用替每個人先寫一堆起始值）
export function resValue(t: GameTableData, pid: string, row: SheetRow): number {
  return t.res[pid]?.[row.id] ?? clampValue(row.init)
}

// 計分表的列若「取自資源」，找出對應的資源列
export function linkedResource(t: GameTableData, row: SheetRow): SheetRow | null {
  if (!row.from) return null
  const name = row.from.trim()
  return t.resRows.find((r) => r.name.trim() === name) ?? null
}

// 這一格的數字：取自資源的列自動換算（每 per 個算 1，無條件捨去），其他用手動輸入（沒記錄＝0）
export function cellValue(t: GameTableData, row: SheetRow, pid: string): number {
  const link = linkedResource(t, row)
  if (link) {
    const v = resValue(t, pid, link)
    return Math.max(0, Math.floor(v / Math.max(1, row.per ?? 1)))
  }
  return t.scores[pid]?.[row.id] ?? 0
}

export function totalOf(t: GameTableData, pid: string): number {
  let sum = 0
  for (const row of t.scoreRows) sum += rowPoints(row, cellValue(t, row, pid))
  return sum
}

// ───────────── 骰子 ─────────────

export function diceTemplate(n: number): DiceFace[] {
  return Array.from({ length: n }, (_, i) => ({ label: String(i + 1), qty: 1 }))
}

export function newDiceGroup(): DiceGroup {
  return { id: uid(), name: '', count: 1, faces: diceTemplate(6), results: [] }
}

export function faceTotal(faces: DiceFace[]): number {
  return faces.reduce((sum, f) => sum + f.qty, 0)
}

function bag(faces: DiceFace[]): string[] {
  const out: string[] = []
  for (const f of faces) for (let i = 0; i < f.qty; i += 1) out.push(f.label)
  return out
}

export function rollDie(faces: DiceFace[]): string {
  const b = bag(faces)
  if (b.length === 0) return '?'
  return b[Math.floor(Math.random() * b.length)]
}

export function rollGroup(g: DiceGroup): string[] {
  return Array.from({ length: g.count }, () => rollDie(g.faces))
}

function isNum(s: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(s)
}

// 全部是數字面 → 合計；有文字面 → 統計各面出現幾顆
export function summarize(results: string[]): string {
  if (results.length === 0) return ''
  if (results.every(isNum)) {
    const sum = results.reduce((s, x) => s + Number(x), 0)
    return results.length === 1 ? `${sum}` : `合計 ${Math.round(sum * 100) / 100}（${results.join('＋')}）`
  }
  const order: string[] = []
  const count = new Map<string, number>()
  for (const r of results) {
    if (!count.has(r)) order.push(r)
    count.set(r, (count.get(r) ?? 0) + 1)
  }
  return order.map((k) => `${k}×${count.get(k)}`).join('、')
}

export function diceSummaryText(g: DiceGroup): string {
    // 面數太多時只寫頭尾（例：d20 → 20 面（1…20）），不然卡片會被撐出邊界
  if (g.faces.length > 8) return `${g.faces.length} 面（${g.faces[0].label}…${g.faces[g.faces.length - 1].label}）`
  return g.faces.map((f) => (f.qty > 1 ? `${f.label}×${f.qty}` : f.label)).join(' ')
}
