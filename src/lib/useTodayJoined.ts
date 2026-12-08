import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { todayLocal } from './useLoyalty'
import { ATTENDANCE_CONFIRMED_EVENT } from './useTodayTask'

// 今天（台北）我有沒有在某場還沒結束的聚會名單上：不管是建立聚會時被加入、管理者之後在管理加入、
// 還是自己用連結或 QR 加入，只要在名單上就算。回傳場數（0＝沒有）。
// 導覽列「聚會」依它顯示很明顯的提示，直到聚會結束才消失（點過也不消失）。
// 管理者在別的手機加人時這支手機不會即時知道，所以回到網頁、報到完成時重讀，另外每 60 秒讀一次。
type Row = { id: string; gathered_on: string; ended_at: string | null }

export function useTodayJoined(userId: string | null, enabled: boolean): number {
  const [count, setCount] = useState(0)

  const load = useCallback(async () => {
    if (!userId || !enabled) {
      setCount(0)
      return
    }
    const res = await supabase.rpc('get_my_gatherings')
    if (res.error) return
    const today = todayLocal()
    const rows = (res.data ?? []) as Row[]
    setCount(rows.filter((row) => row.gathered_on === today && !row.ended_at).length)
  }, [userId, enabled])

  useEffect(() => {
    void load()
    function handleVisible() {
      if (document.visibilityState === 'visible') void load()
    }
    function handleConfirmed() {
      void load()
    }
    document.addEventListener('visibilitychange', handleVisible)
    window.addEventListener(ATTENDANCE_CONFIRMED_EVENT, handleConfirmed)
    const timer = window.setInterval(() => void load(), 60000)
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener(ATTENDANCE_CONFIRMED_EVENT, handleConfirmed)
      window.clearInterval(timer)
    }
  }, [load])

  return count
}
