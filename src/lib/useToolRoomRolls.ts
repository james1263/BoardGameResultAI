import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { KEEP_ROLLS, type RollPart, type RollRow } from './diceRollSync'

// 小工具房間的擲骰紀錄：進房讀最近 20 筆，之後 Realtime 收新的（自己擲的也從這裡來，畫面只信資料庫）
export type RoomRoll = { id: string; who: string; parts: RollPart[]; at: string }

function toRoll(raw: unknown): RoomRoll | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as { id?: unknown; who?: unknown; parts?: unknown; created_at?: unknown }
  if (typeof o.id !== 'string' || !Array.isArray(o.parts)) return null
  const parts: RollPart[] = []
  for (const p of o.parts) {
    if (!p || typeof p !== 'object') continue
    const x = p as { n?: unknown; i?: unknown; r?: unknown }
    if (!Array.isArray(x.r)) continue
    parts.push({ n: String(x.n ?? ''), i: String(x.i ?? '🎲'), r: x.r.map((v) => String(v)) })
  }
  return { id: o.id, who: typeof o.who === 'string' ? o.who : '', parts, at: typeof o.created_at === 'string' ? o.created_at : '' }
}

export function useToolRoomRolls(roomId: string | null): RoomRoll[] {
  const [rolls, setRolls] = useState<RoomRoll[]>([])

  useEffect(() => {
    if (!roomId) {
      setRolls([])
      return
    }
    let cancelled = false
    function add(incoming: RoomRoll[]) {
      setRolls((cur) => {
        const map = new Map(cur.map((r) => [r.id, r]))
        for (const r of incoming) map.set(r.id, r)
        return [...map.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 20)
      })
    }
    const channel = supabase
      .channel(`tool-room-dice-${roomId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'tool_room_dice', filter: `room_id=eq.${roomId}` },
        (payload) => {
          const r = toRoll(payload.new)
          if (r) add([r])
        },
      )
      .subscribe()
    void (async () => {
      const { data } = await supabase
        .from('tool_room_dice')
        .select('id, who, parts, created_at')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(20)
      if (cancelled || !data) return
      add(data.map(toRoll).filter((r): r is RoomRoll => r !== null))
    })()
    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [roomId])

  return rolls
}

// 給跑馬燈與抽屜用的格式（和遊戲桌的 RollRow 一樣）：只留最近 KEEP_ROLLS 筆，時間轉成毫秒
export function useToolRoomRollRows(roomId: string | null): RollRow[] {
  const rolls = useToolRoomRolls(roomId)
  return useMemo(
    () =>
      rolls.slice(0, KEEP_ROLLS).map((r) => ({
        id: r.id,
        who: r.who || '玩家',
        parts: r.parts,
        at: Date.parse(r.at) || 0,
      })),
    [rolls],
  )
}
