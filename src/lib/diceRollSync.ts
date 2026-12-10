import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

// 骰子結果同步：擲完把結果寫進 game_table_dice_rolls（每桌只留最近 5 筆），
// 同一桌的人用 Supabase Realtime 即時看到。骰子組本身仍只存在各自的手機。

export type RollPart = { n: string; i: string; r: string[] }
export type RollRow = { id: string; who: string; parts: RollPart[]; at: number }

export const KEEP_ROLLS = 5

type DbRow = { id: string; table_id: string; who: string; parts: unknown; created_at: string }

function cleanParts(raw: unknown): RollPart[] {
  if (!Array.isArray(raw)) return []
  const out: RollPart[] = []
  for (const x of raw) {
    if (typeof x !== 'object' || x === null) continue
    const p = x as Partial<RollPart>
    if (typeof p.n !== 'string' || !Array.isArray(p.r)) continue
    out.push({
      n: p.n,
      i: typeof p.i === 'string' ? p.i : '🎲',
      r: p.r.filter((v): v is string => typeof v === 'string'),
    })
  }
  return out.slice(0, 8)
}

function toRow(d: DbRow): RollRow {
  return { id: d.id, who: d.who, parts: cleanParts(d.parts), at: new Date(d.created_at).getTime() }
}

function keep(list: RollRow[]): RollRow[] {
  return list.slice().sort((a, b) => b.at - a.at).slice(0, KEEP_ROLLS)
}

function explain(message: string): string {
  if (message.includes('table closed')) return '這桌已經結束，結果沒有同步。'
  if (message.includes('not your slot')) return '你不是這桌的玩家，結果只有你自己看得到。'
  if (message.includes('admin only')) return '只有管理者能清除紀錄。'
  if (message.includes('not signed in')) return '請先登入。'
  return '結果沒有同步成功，只有你自己看得到。'
}

export function useDiceRolls(tableId: string) {
  const [rolls, setRolls] = useState<RollRow[]>([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const r = await supabase
      .from('game_table_dice_rolls')
      .select('id, table_id, who, parts, created_at')
      .eq('table_id', tableId)
      .order('created_at', { ascending: false })
      .limit(KEEP_ROLLS)
    if (r.error) return
    setRolls(keep(((r.data ?? []) as DbRow[]).map(toRow)))
  }, [tableId])

  useEffect(() => {
    void load()
    const channel = supabase
      .channel(`dice-rolls-${tableId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_table_dice_rolls', filter: `table_id=eq.${tableId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id?: string }).id
            if (id) setRolls((cur) => cur.filter((x) => x.id !== id))
            return
          }
          const row = toRow(payload.new as unknown as DbRow)
          setRolls((cur) => keep([row, ...cur.filter((x) => x.id !== row.id)]))
        },
      )
      .subscribe((status) => {
        // 連上（或斷線重連）時補讀一次，避免漏掉中間的結果
        if (status === 'SUBSCRIBED') void load()
      })
    function handleVisible() {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      void supabase.removeChannel(channel)
    }
  }, [tableId, load])

  const roll = useCallback(
    async (parts: RollPart[], who: string): Promise<boolean> => {
      const r = await supabase.rpc('game_table_roll', { p_table: tableId, p_who: who, p_parts: parts })
      if (r.error || typeof r.data !== 'string') {
        setError(explain(r.error?.message ?? ''))
        return false
      }
      setError('')
      // 〔規則 194，防殘影〕不再先把「自己傳出去的名字」放進畫面：資料庫存下來的名字和這裡傳的不一樣（例如傳「Sforza（James）」、存成「James」），
      // 以前自己的跑馬燈會先閃出一格舊名字，下一秒 Realtime 傳回來才換掉。現在直接讀資料庫這一筆（Realtime 傳來同一筆會依 id 合併，不會重複）。
      await load()
      return true
    },
    [tableId, load],
  )

  const clear = useCallback(async (): Promise<boolean> => {
    const r = await supabase.rpc('game_table_clear_rolls', { p_table: tableId })
    if (r.error) {
      setError(explain(r.error.message))
      return false
    }
    setRolls([])
    return true
  }, [tableId])

  const clearError = useCallback(() => setError(''), [])

  return { rolls, error, clearError, roll, clear }
}
