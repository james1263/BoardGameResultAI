import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

export type ScoreItem = { n: string; i: string; v: number; g: 1 | -1; a?: boolean }

// 各項分數（game_final_scores.items，規則 144）；舊分數沒有 → null
export function parseScoreItems(raw: unknown): ScoreItem[] | null {
  if (!Array.isArray(raw)) return null
  const out: ScoreItem[] = []
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue
    const o = x as Record<string, unknown>
    out.push({ n: String(o.n ?? ''), i: String(o.i ?? ''), v: Number(o.v ?? 0) || 0, g: Number(o.g) < 0 ? -1 : 1, a: o.a === true })
  }
  return out.length > 0 ? out : null
}

export type MyGameScore = { id: string | null; rankHidden: boolean; score: number; rank: number | null; players: number; items: ScoreItem[] | null }

type Row = {
  out_id?: string | null
  out_rank_hidden?: boolean | null
  out_gathering: string
  out_bgg_name: string
  out_score: number | string
  out_rank: number | null
  out_players: number | null
  out_items?: unknown
}

const EMPTY = new Map<string, MyGameScore[]>()

// 我在每場聚會、每款遊戲的終局分數；key＝`聚會 id|bggName`，同一款打了好幾局就有好幾筆（依存檔先後）
export function useMyGatheringScores() {
  const [state, setState] = useState<{ map: Map<string, MyGameScore[]>; error: boolean } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    supabase.rpc('get_my_gathering_scores').then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        console.error('讀取聚會分數失敗：', error)
        setState({ map: EMPTY, error: true })
        return
      }
      const map = new Map<string, MyGameScore[]>()
      for (const row of (data ?? []) as Row[]) {
        const key = `${row.out_gathering}|${row.out_bgg_name}`
        const item: MyGameScore = {
          id: row.out_id ?? null,
          rankHidden: row.out_rank_hidden === true,
          score: Number(row.out_score),
          rank: row.out_rank ?? null,
          players: Number(row.out_players ?? 0),
          items: parseScoreItems(row.out_items),
        }
        const list = map.get(key)
        if (list) list.push(item)
        else map.set(key, [item])
      }
      setState({ map, error: false })
    })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])
  // 隱藏／顯示自己在這一局的名次（只影響「我的聚會」的名次顯示，分數與排行榜不變）
  const setRankHidden = useCallback(
    async (id: string, hidden: boolean) => {
      const { error } = await supabase.rpc('my_final_score_set_rank_hidden', { p_id: id, p_hidden: hidden })
      if (error) console.error('隱藏名次失敗：', error)
      else reload()
    },
    [reload],
  )
  return { loading: state === null, error: state?.error ?? false, scores: state?.map ?? EMPTY, reload, setRankHidden }
}
