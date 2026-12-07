import { supabase } from './supabase'
import type { RollPart } from './diceRollSync'

// 小工具房間（規則 64／68）：建房、掃碼連結、入座。資料表與函式見 BoardGameSQL/tool_rooms.sql。
// 掃碼連結用 ?tool=<token>，和聚會報到的 ?join= 分開存、分開處理。

export const TOOL_ROOM_KEY = 'boardgame-toolroom-token'

// 房主寫進房間的工具清單（資料庫只檢查大小與型別，形狀由前端決定）；目前只有資源計數器
export type ToolRoomRow = { id: string; name: string; icon: string; init: number }
export type ToolRoomResTool = { key: string; kind: 'resource'; title: string; rows: ToolRoomRow[] }
export type ToolRoomDiceGroup = { id: string; name: string; icon: string; faces: Array<{ label: string; qty: number }> }
export type ToolRoomDiceTool = { key: string; kind: 'dice'; groups: ToolRoomDiceGroup[] }
// 計分表（規則 86）：只在房主按「開始終局算分」（final＝true）後才同步分數；rows 是算分項目，from／per 是「取自資源」連動
export type ToolRoomScoreRow = { id: string; name: string; icon: string; sign: 1 | -1; mult: number; from?: string; per?: number }
export type ToolRoomScoreTool = { key: string; kind: 'score'; title: string; final: boolean; rows: ToolRoomScoreRow[] }
export type ToolRoomTool = ToolRoomResTool | ToolRoomDiceTool | ToolRoomScoreTool
export type ToolRoomConfig = { v: 1; tools: ToolRoomTool[] }

function parseConfig(raw: unknown): ToolRoomConfig | null {
  if (!raw || typeof raw !== 'object') return null
  const list = (raw as { tools?: unknown }).tools
  if (!Array.isArray(list)) return null
  const tools: ToolRoomTool[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const o = item as { key?: unknown; kind?: unknown; title?: unknown; rows?: unknown; groups?: unknown; final?: unknown }
    if (typeof o.key !== 'string') continue
    if (o.kind === 'resource' && Array.isArray(o.rows)) {
      const rows: ToolRoomRow[] = []
      for (const r of o.rows) {
        if (!r || typeof r !== 'object') continue
        const x = r as { id?: unknown; name?: unknown; icon?: unknown; init?: unknown }
        if (typeof x.id !== 'string' || !x.id) continue
        rows.push({
          id: x.id,
          name: typeof x.name === 'string' ? x.name : '',
          icon: typeof x.icon === 'string' ? x.icon : '',
          init: typeof x.init === 'number' && Number.isFinite(x.init) ? x.init : 0,
        })
      }
      tools.push({ key: o.key, kind: 'resource', title: typeof o.title === 'string' ? o.title : '', rows })
    } else if (o.kind === 'score' && Array.isArray(o.rows)) {
      const rows: ToolRoomScoreRow[] = []
      for (const r of o.rows) {
        if (!r || typeof r !== 'object') continue
        const x = r as { id?: unknown; name?: unknown; icon?: unknown; sign?: unknown; mult?: unknown; from?: unknown; per?: unknown }
        if (typeof x.id !== 'string' || !x.id) continue
        const row: ToolRoomScoreRow = {
          id: x.id,
          name: typeof x.name === 'string' ? x.name : '',
          icon: typeof x.icon === 'string' ? x.icon : '',
          sign: x.sign === -1 ? -1 : 1,
          mult: typeof x.mult === 'number' && Number.isFinite(x.mult) ? x.mult : 1,
        }
        if (typeof x.from === 'string' && x.from.trim()) {
          row.from = x.from
          row.per = typeof x.per === 'number' && Number.isFinite(x.per) ? Math.max(1, x.per) : 1
        }
        rows.push(row)
      }
      tools.push({ key: o.key, kind: 'score', title: typeof o.title === 'string' ? o.title : '', final: o.final === true, rows })
    } else if (o.kind === 'dice' && Array.isArray(o.groups)) {
      const groups: ToolRoomDiceGroup[] = []
      for (const g of o.groups) {
        if (!g || typeof g !== 'object') continue
        const x = g as { id?: unknown; name?: unknown; icon?: unknown; faces?: unknown }
        if (typeof x.id !== 'string' || !x.id || !Array.isArray(x.faces)) continue
        const faces: Array<{ label: string; qty: number }> = []
        for (const face of x.faces) {
          if (!face || typeof face !== 'object') continue
          const y = face as { label?: unknown; qty?: unknown }
          const qty = typeof y.qty === 'number' && Number.isFinite(y.qty) ? Math.max(1, Math.round(y.qty)) : 1
          faces.push({ label: String(y.label ?? ''), qty })
        }
        if (faces.length === 0) continue
        groups.push({
          id: x.id,
          name: typeof x.name === 'string' ? x.name : '',
          icon: typeof x.icon === 'string' && x.icon ? x.icon : '🎲',
          faces,
        })
      }
      tools.push({ key: o.key, kind: 'dice', groups })
    }
  }
  return { v: 1, tools }
}

export function resToolOf(cfg: ToolRoomConfig | null): ToolRoomResTool | null {
  for (const t of cfg?.tools ?? []) if (t.kind === 'resource') return t
  return null
}

export function scoreToolOf(cfg: ToolRoomConfig | null): ToolRoomScoreTool | null {
  for (const t of cfg?.tools ?? []) if (t.kind === 'score' && t.rows.length > 0) return t
  return null
}

export function diceToolOf(cfg: ToolRoomConfig | null): ToolRoomDiceTool | null {
  for (const t of cfg?.tools ?? []) if (t.kind === 'dice' && t.groups.length > 0) return t
  return null
}

export type ToolRoomInfo = {
  title: string
  names: string[]
  count: number
  taken: number[]
  mySeat: number | null
  open: boolean
  closed: boolean
  isOwner: boolean
  config: ToolRoomConfig | null
}

export function toolRoomLink(token: string): string {
  return `${window.location.origin}/?tool=${token}&openExternalBrowser=1`
}

function isValidToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{8,100}$/.test(value)
}

// 讀網址的 ?tool=：存進 localStorage（登入會跳轉頁面，回來還找得到）並把它從網址列拿掉
export function readToolToken(): string | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get('tool')
    if (fromUrl) {
      params.delete('tool')
      const query = params.toString()
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (query ? `?${query}` : '') + window.location.hash,
      )
      if (isValidToken(fromUrl)) {
        localStorage.setItem(TOOL_ROOM_KEY, fromUrl)
        return fromUrl
      }
      return null
    }
    const stored = localStorage.getItem(TOOL_ROOM_KEY)
    return stored && isValidToken(stored) ? stored : null
  } catch {
    return null
  }
}

export function clearToolToken() {
  try {
    localStorage.removeItem(TOOL_ROOM_KEY)
  } catch {
    // 清不掉也不影響使用
  }
}

function errText(message: string): string {
  if (message.includes('not vip')) return '建立房間需要 VIP。'
  if (message.includes('not logged in')) return '請先登入。'
  if (message.includes('too many rooms')) return '進行中的房間已經 10 間，請先關掉舊的。'
  if (message.includes('bad player count')) return '玩家要 2～15 人。'
  if (message.includes('config too large')) return '工具內容太大，無法同步。'
  return message
}

export async function createToolRoom(
  title: string,
  names: string[],
): Promise<{ id: string; token: string } | { error: string }> {
  const { data, error } = await supabase.rpc('tool_room_create', { p_title: title, p_names: names })
  if (error) return { error: errText(error.message) }
  const row = (data as Array<{ out_room: string; out_token: string }> | null)?.[0]
  if (!row) return { error: '建房失敗，沒有回傳資料。' }
  return { id: row.out_room, token: row.out_token }
}

export type JoinStatus = 'not_logged_in' | 'invalid' | 'not_vip' | 'owner' | 'already' | 'closed' | 'ended' | 'ok'

export async function joinToolRoom(token: string): Promise<{ status: JoinStatus; room: string | null } | { error: string }> {
  const { data, error } = await supabase.rpc('tool_room_join', { p_token: token })
  if (error) return { error: errText(error.message) }
  const row = (data as Array<{ out_status: JoinStatus; out_room: string | null }> | null)?.[0]
  if (!row) return { error: '加入失敗，沒有回傳資料。' }
  return { status: row.out_status, room: row.out_room }
}

export async function fetchToolRoomInfo(room: string): Promise<ToolRoomInfo | { error: string }> {
  const { data, error } = await supabase.rpc('tool_room_info', { p_room: room })
  if (error) return { error: errText(error.message) }
  const row = (
    data as Array<{
      out_title: string
      out_names: unknown
      out_count: number
      out_taken: unknown
      out_my_seat: number | null
      out_open: boolean
      out_closed: boolean
      out_is_owner: boolean
      out_config: unknown
    }> | null
  )?.[0]
  if (!row) return { error: '找不到這個房間。' }
  const names = Array.isArray(row.out_names) ? row.out_names.map((n) => String(n ?? '')) : []
  const taken = Array.isArray(row.out_taken) ? row.out_taken.map((n) => Number(n)) : []
  return {
    title: row.out_title,
    names,
    count: row.out_count,
    taken,
    mySeat: row.out_my_seat,
    open: row.out_open,
    closed: row.out_closed,
    isOwner: row.out_is_owner,
    config: parseConfig(row.out_config),
  }
}

export type ClaimResult = 'ok' | 'taken' | 'ended' | 'closed' | 'not_vip' | 'not_logged_in' | 'no_room' | 'bad_seat'

export async function claimToolSeat(room: string, seat: number): Promise<ClaimResult | { error: string }> {
  const { data, error } = await supabase.rpc('tool_room_claim_seat', { p_room: room, p_seat: seat })
  if (error) return { error: errText(error.message) }
  return String(data) as ClaimResult
}

export async function releaseToolSeat(room: string): Promise<boolean> {
  const { error } = await supabase.rpc('tool_room_release_seat', { p_room: room })
  return !error
}

export async function closeToolRoom(room: string): Promise<void> {
  await supabase.rpc('tool_room_close', { p_room: room })
}

export function seatLabel(names: string[], seat: number): string {
  const n = (names[seat] ?? '').trim()
  return n ? n : `玩家${seat + 1}`
}

// 房主：把工具清單（資源列的名稱、圖示、起始值）寫進房間，掃碼的人才有表格可以顯示
export async function setToolRoomConfig(room: string, config: ToolRoomConfig): Promise<boolean> {
  const { error } = await supabase.rpc('tool_room_set_config', { p_room: room, p_config: config })
  return !error
}

// 改一格數字：只能改自己那位；房主可改全部。回 false＝沒寫進去（房間已結束、座位不對、網路等）
export async function setToolRoomValue(
  room: string,
  seat: number,
  tool: string,
  row: string,
  value: number,
): Promise<boolean> {
  const { error } = await supabase.rpc('tool_room_set_value', {
    p_room: room,
    p_seat: seat,
    p_tool: tool,
    p_row: row,
    p_value: value,
  })
  return !error
}

// 擲骰：房主或已入座的人；parts 的格式和遊戲桌骰子同步一樣（n＝名稱、i＝圖示、r＝各顆結果）；房間只留最近 20 筆
export async function rollToolRoom(room: string, who: string, parts: RollPart[]): Promise<boolean> {
  const { error } = await supabase.rpc('tool_room_roll', { p_room: room, p_who: who, p_parts: parts })
  return !error
}
