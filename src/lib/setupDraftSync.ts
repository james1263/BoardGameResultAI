import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { supabase } from './supabase'
import { cleanDraft, type Draft, type LocalStore } from './gameTable'

// 開桌設定草稿同步（成員協助設定第 2 步）
// 只同步「選了遊戲」的草稿（game_setup_drafts，每場聚會每款遊戲一份）；沒選遊戲的草稿仍只存這支手機。
// 本機 localStorage 繼續當快取；資料庫有資料時，打開設定畫面以資料庫為準。
// 這一步只有管理者讀寫；成員的協助設定介面與鎖定是第 3 步。

export type DraftRow = {
  gathering_id: string
  bgg_name: string
  title: string
  tools: string[]
  res_rows: unknown
  score_rows: unknown
  dice: unknown
  players: unknown
  updated_by: string | null
  updated_at: string
}

const SAVE_DELAY = 800

// 比對用的簽章：只含會同步的欄位，骰子結果不算（骰子結果不存草稿）
function sig(d: Draft): string {
  return JSON.stringify({
    t: d.title,
    k: d.tools,
    p: d.players,
    r: d.resRows,
    s: d.scoreRows,
    d: (d.dice ?? []).map((g) => ({ ...g, results: [] })),
  })
}

export function fromRow(r: DraftRow, keep: Draft | null): Draft | null {
  const d = cleanDraft({
    title: r.title,
    bggName: r.bgg_name,
    tools: r.tools,
    players: r.players,
    resRows: r.res_rows,
    scoreRows: r.score_rows,
    dice: r.dice,
  })
  if (!d) return null
  return !keep || keep.preset === undefined ? d : { ...d, preset: keep.preset }
}

export function useSetupDraftSync(
  gatheringId: string,
  enabled: boolean,
  myId: string | null,
  local: LocalStore,
  setLocal: Dispatch<SetStateAction<LocalStore>>,
): { discard: (bgg: string | null) => Promise<void>; saveError: string } {
  const bgg = local.draft?.bggName ?? null
  const draftRef = useRef<Draft | null>(local.draft)
  draftRef.current = local.draft
  // 資料庫目前（我們所知）的簽章；和畫面一樣就不必再寫
  const synced = useRef('')
  // 自己送出過的簽章，用來忽略 Realtime 傳回來的「自己的回聲」
  const sent = useRef(new Set<string>())
  // 這款遊戲的草稿讀過資料庫了才開始寫，免得用空草稿蓋掉別人的
  const [readyKey, setReadyKey] = useState('')
  // 寫進資料庫失敗時的訊息（設定畫面會顯示，免得以為存好了）
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!enabled || !bgg) return
    let alive = true
    setReadyKey('')
    void supabase
      .from('game_setup_drafts')
      .select('*')
      .eq('gathering_id', gatheringId)
      .eq('bgg_name', bgg)
      .maybeSingle()
      .then((res) => {
        if (!alive || res.error) return
        synced.current = ''
        if (res.data) {
          const cur = draftRef.current
          const nd = cur && cur.bggName === bgg ? fromRow(res.data as DraftRow, cur) : null
          if (nd) {
            synced.current = sig(nd)
            setLocal((c) => (c.draft && c.draft.bggName === bgg ? { ...c, draft: nd } : c))
          }
        }
        setReadyKey(bgg)
      })
    return () => {
      alive = false
    }
  }, [enabled, bgg, gatheringId, setLocal])

  useEffect(() => {
    const d = local.draft
    if (!enabled || !bgg || !d || readyKey !== bgg) return
    const s = sig(d)
    if (s === synced.current) return
    const timer = window.setTimeout(() => {
      sent.current.add(s)
      if (sent.current.size > 30) sent.current = new Set([...sent.current].slice(-10))
      void supabase
        .from('game_setup_drafts')
        .upsert(
          {
            gathering_id: gatheringId,
            bgg_name: bgg,
            title: d.title,
            tools: d.tools,
            res_rows: d.resRows,
            score_rows: d.scoreRows,
            dice: (d.dice ?? []).map((g) => ({ ...g, results: [] })),
            players: d.players,
            updated_by: myId,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'gathering_id,bgg_name' },
        )
        .then((res) => {
          if (res.error) {
            console.warn('game_setup_drafts 寫入失敗', res.error.message)
            setSaveError(res.error.message)
          } else {
            synced.current = s
            setSaveError('')
          }
        })
    }, SAVE_DELAY)
    return () => window.clearTimeout(timer)
  }, [enabled, bgg, local.draft, readyKey, gatheringId, myId])

  useEffect(() => {
    if (!enabled) return
    const channel = supabase
      .channel(`setup-drafts-${gatheringId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_setup_drafts', filter: `gathering_id=eq.${gatheringId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') return
          const cur = draftRef.current
          const row = payload.new as unknown as DraftRow
          if (!cur || !cur.bggName || row.bgg_name !== cur.bggName) return
          const nd = fromRow(row, cur)
          if (!nd) return
          const s = sig(nd)
          if (s === sig(cur)) {
            synced.current = s
            return
          }
          if (sent.current.has(s)) return
          synced.current = s
          setLocal((c) => (c.draft && c.draft.bggName === row.bgg_name ? { ...c, draft: nd } : c))
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [enabled, gatheringId, setLocal])

  // 開桌成功（或放棄）後，把資料庫草稿刪掉
  const discard = useCallback(
    async (name: string | null) => {
      if (!enabled || !name) return
      synced.current = ''
      await supabase.from('game_setup_drafts').delete().eq('gathering_id', gatheringId).eq('bgg_name', name)
    },
    [enabled, gatheringId],
  )

  return { discard, saveError }
}

// ───────────── 鎖定狀態與重讀草稿（成員協助設定第 3 步）─────────────

export type SetupTool = 'resource' | 'score' | 'dice'
// name：持有者顯示名（隱藏暱稱者對非管理者顯示「匿名玩家」）；mine：是不是我；鎖 5 分鐘沒續約就失效
export type SetupLock = { tool: SetupTool; name: string; mine: boolean; at: string }

export async function fetchSetupLocks(gatheringId: string, bgg: string): Promise<SetupLock[]> {
  const res = await supabase.rpc('get_game_setup_locks', { p_gathering: gatheringId, p_bgg: bgg })
  if (res.error || !Array.isArray(res.data)) return []
  return (res.data as SetupLock[]).filter(
    (l) => l && (l.tool === 'resource' || l.tool === 'score' || l.tool === 'dice'),
  )
}

// 重讀資料庫草稿：開始這桌前用最新版（成員剛改完不會被舊畫面蓋掉）
export async function fetchRemoteDraft(
  gatheringId: string,
  bgg: string,
): Promise<{ draft: Draft; updatedBy: string | null } | null> {
  const res = await supabase
    .from('game_setup_drafts')
    .select('*')
    .eq('gathering_id', gatheringId)
    .eq('bgg_name', bgg)
    .maybeSingle()
  if (res.error || !res.data) return null
  const row = res.data as DraftRow
  const draft = fromRow(row, null)
  return draft ? { draft, updatedBy: row.updated_by } : null
}

// 這款遊戲目前有效的鎖：打開時讀一次、每 20 秒補讀、鎖表有變動就重讀
export function useSetupLocks(
  gatheringId: string,
  bgg: string | null,
  enabled: boolean,
): { locks: SetupLock[]; refresh: () => Promise<void> } {
  const [locks, setLocks] = useState<SetupLock[]>([])
  const refresh = useCallback(async () => {
    if (!bgg) {
      setLocks([])
      return
    }
    setLocks(await fetchSetupLocks(gatheringId, bgg))
  }, [gatheringId, bgg])

  useEffect(() => {
    if (!enabled || !bgg) {
      setLocks([])
      return
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 20000)
    const channel = supabase
      .channel(`setup-locks-${gatheringId}-${bgg}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'game_setup_locks', filter: `gathering_id=eq.${gatheringId}` },
        () => void refresh(),
      )
      .subscribe()
    return () => {
      window.clearInterval(timer)
      void supabase.removeChannel(channel)
    }
  }, [enabled, bgg, gatheringId, refresh])

  return { locks, refresh }
}
