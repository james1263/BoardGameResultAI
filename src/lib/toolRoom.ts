import { supabase } from './supabase'

// 小工具房間（規則 64／68）：建房、掃碼連結、入座。資料表與函式見 BoardGameSQL/tool_rooms.sql。
// 掃碼連結用 ?tool=<token>，和聚會報到的 ?join= 分開存、分開處理。

export const TOOL_ROOM_KEY = 'boardgame-toolroom-token'

export type ToolRoomInfo = {
  title: string
  names: string[]
  count: number
  taken: number[]
  mySeat: number | null
  open: boolean
  closed: boolean
  isOwner: boolean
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
