import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// 房主端：目前有哪些座位已被人坐走（Realtime 聽 tool_room_seats，房主讀得到自己房間的座位）
export function useToolRoomSeats(roomId: string | null): number[] {
  const [taken, setTaken] = useState<number[]>([])

  useEffect(() => {
    if (!roomId) {
      setTaken([])
      return
    }
    let cancelled = false
    async function load() {
      const { data } = await supabase.from('tool_room_seats').select('seat').eq('room_id', roomId)
      if (cancelled || !data) return
      setTaken((data as Array<{ seat: number }>).map((r) => r.seat))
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

  return taken
}
