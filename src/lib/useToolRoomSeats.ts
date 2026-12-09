import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export type ToolRoomSeatRow = { seat: number; name: string; left: boolean }

// 房主端：房間裡每一格的名字與是否離開（Realtime 聽 tool_room_seats，房主讀得到自己房間的座位）
export function useToolRoomSeats(roomId: string | null): ToolRoomSeatRow[] {
  const [rows, setRows] = useState<ToolRoomSeatRow[]>([])

  useEffect(() => {
    if (!roomId) {
      setRows([])
      return
    }
    let cancelled = false
    async function load() {
      const { data } = await supabase.from('tool_room_seats').select('seat, name, left_at').eq('room_id', roomId)
      if (cancelled || !data) return
      const list = (data as Array<{ seat: number; name: string | null; left_at: string | null }>)
        .map((r) => ({ seat: r.seat, name: r.name ?? '', left: r.left_at !== null }))
        .sort((a, b) => a.seat - b.seat)
      setRows(list)
    }
    void load()
    const channel = supabase
      .channel(`tool-room-seats-${roomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tool_room_seats', filter: `room_id=eq.${roomId}` }, () => {
        void load()
      })
      .subscribe()
    return () => {
      cancelled = true
      void supabase.removeChannel(channel)
    }
  }, [roomId])

  return rows
}
