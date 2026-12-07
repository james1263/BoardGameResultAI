import { useEffect, useRef } from 'react'
import { supabase } from './supabase'

// 小工具房間的數字同步：進房先讀全部（自己寫過的也算，重新整理後才接得回來），
// 之後 Realtime 只轉送「別人」改的（自己改的畫面上本來就有，不用再套一次）。
// 呼叫端只要在 onChange 裡把數字寫進畫面。
export type RoomValueEvent = { seat: number; tool: string; row: string; value: number }

type Row = { seat: number; tool_key: string; row_key: string; value: number | string; updated_by: string | null }

export function useToolRoomValues(roomId: string | null, onChange: (e: RoomValueEvent) => void) {
  const cb = useRef(onChange)
  cb.current = onChange

  useEffect(() => {
    if (!roomId) return
    let cancelled = false
    let selfId: string | null = null
    let channel: ReturnType<typeof supabase.channel> | null = null

    function emit(r: Row) {
      const value = Number(r.value)
      if (!Number.isFinite(value)) return
      cb.current({ seat: r.seat, tool: r.tool_key, row: r.row_key, value })
    }

    async function start() {
      const { data: s } = await supabase.auth.getSession()
      selfId = s.session?.user.id ?? null
      if (cancelled) return
      channel = supabase
        .channel(`tool-room-values-${roomId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'tool_room_values', filter: `room_id=eq.${roomId}` },
          (payload) => {
            const row = payload.new as unknown as Partial<Row> | null
            if (!row || typeof row.seat !== 'number' || !row.tool_key || !row.row_key) return
            if (selfId && row.updated_by === selfId) return
            emit(row as Row)
          },
        )
        .subscribe()
      const { data } = await supabase
        .from('tool_room_values')
        .select('seat, tool_key, row_key, value, updated_by')
        .eq('room_id', roomId)
      if (cancelled || !data) return
      for (const r of data as Row[]) emit(r)
    }
    void start()

    return () => {
      cancelled = true
      if (channel) void supabase.removeChannel(channel)
    }
  }, [roomId])
}
