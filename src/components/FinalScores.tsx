import { useEffect, useMemo, useState } from 'react'
import type { BoardGame } from '../data/boardGames.generated'
import { supabase } from '../lib/supabase'
import WindowHead from './WindowHead'
import { ScoreChip } from './ScoreItemsDialog'
import { parseScoreItems } from '../lib/useMyGatheringScores'
import '../styles/final-scores.css'

// 終局分數：遊戲桌結束後由管理者的手機自動存到 game_final_scores（見 BoardGameSQL/game_final_scores.sql）。
// mode='mine'：我的俱樂部「我的分數」，只看自己的；mode='all'：統計中心「歷史分數」，所有人的，
// 隱藏暱稱者由資料庫換成「匿名玩家」（管理者與本人除外）。前端只能走函式讀取，不能直接讀表。

type MineRow = {
  out_id: string
  out_played_on: string
  out_bgg_name: string
  out_score: number | string
  out_rank: number
  out_players: number
  out_items?: unknown
}
type AllRow = MineRow & { out_name: string; out_me: boolean }

type Status = 'loading' | 'ready' | 'error'

function norm(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '')
}

function fmt(score: number | string): string {
  const n = Number(score)
  return Number.isFinite(n) ? String(n) : '—'
}

function useFinalRows<T>(fn: 'get_my_final_scores' | 'get_game_final_scores', enabled: boolean) {
  const [rows, setRows] = useState<T[]>([])
  const [status, setStatus] = useState<Status>('loading')
  useEffect(() => {
    if (!enabled) return
    let dead = false
    setStatus('loading')
    void supabase.rpc(fn, fn === 'get_game_final_scores' ? { p_bgg: null } : undefined).then((res) => {
      if (dead) return
      if (res.error) {
        setStatus('error')
        return
      }
      setRows((res.data ?? []) as T[])
      setStatus('ready')
    })
    return () => {
      dead = true
    }
  }, [fn, enabled])
  return { rows, status }
}

export function FinalScoresList({
  mode,
  enabled,
  boardGames,
  query,
}: {
  mode: 'mine' | 'all'
  enabled: boolean
  boardGames: BoardGame[]
  query: string
}) {
  const mine = useFinalRows<MineRow>('get_my_final_scores', enabled && mode === 'mine')
  const all = useFinalRows<AllRow>('get_game_final_scores', enabled && mode === 'all')
  const status = mode === 'mine' ? mine.status : all.status
  const nameOf = useMemo(() => {
    const map = new Map(boardGames.map((g) => [g.bggName, g.name]))
    return (bgg: string) => map.get(bgg) ?? bgg
  }, [boardGames])
  const keyword = norm(query)

  const mineRows = useMemo(() => {
    const best = new Map<string, number>()
    for (const r of mine.rows) {
      const s = Number(r.out_score)
      if (!best.has(r.out_bgg_name) || s > (best.get(r.out_bgg_name) as number)) best.set(r.out_bgg_name, s)
    }
    return mine.rows
      .filter((r) => !keyword || norm(nameOf(r.out_bgg_name)).includes(keyword) || norm(r.out_bgg_name).includes(keyword))
      .map((r) => ({ r, isBest: Number(r.out_score) === best.get(r.out_bgg_name) }))
  }, [mine.rows, keyword, nameOf])

  // 同一桌的列在資料庫回傳時是連在一起的，每桌剛好 out_players 列
  const groups = useMemo(() => {
    const out: AllRow[][] = []
    let i = 0
    while (i < all.rows.length) {
      const n = Math.max(1, all.rows[i].out_players)
      out.push(all.rows.slice(i, i + n))
      i += n
    }
    return out.filter(
      (g) =>
        !keyword ||
        norm(nameOf(g[0].out_bgg_name)).includes(keyword) ||
        norm(g[0].out_bgg_name).includes(keyword) ||
        g.some((p) => norm(p.out_name).includes(keyword)),
    )
  }, [all.rows, keyword, nameOf])

  if (status === 'loading') return <p className="fsc-note">讀取中…</p>
  if (status === 'error') return <p className="fsc-note">讀取失敗，請稍後再試。</p>

  if (mode === 'mine') {
    if (mine.rows.length === 0) return <p className="fsc-note">還沒有分數紀錄。聚會的遊戲桌用計分表結束後，分數會自動存在這裡。</p>
    if (mineRows.length === 0) return <p className="fsc-note">沒有符合的遊戲。</p>
    return (
      <ul className="fsc-list">
        {mineRows.map(({ r, isBest }) => (
          <li key={r.out_id} className="fsc-card">
            <div className="fsc-top">
              <b className="fsc-game">{nameOf(r.out_bgg_name)}</b>
              <span className="fsc-date">{r.out_played_on}</span>
            </div>
            <div className="fsc-mine">
              <ScoreChip
                className="fsc-big"
                title={nameOf(r.out_bgg_name)}
                total={Number(r.out_score)}
                items={parseScoreItems(r.out_items)}
              >
                {fmt(r.out_score)}
              </ScoreChip>
              <span className="fsc-sub">
                第 {r.out_rank} 名／{r.out_players} 人
              </span>
              {isBest && <span className="fsc-badge">這款最高分</span>}
            </div>
          </li>
        ))}
      </ul>
    )
  }

  if (all.rows.length === 0) return <p className="fsc-note">還沒有分數紀錄。</p>
  if (groups.length === 0) return <p className="fsc-note">沒有符合的紀錄。</p>
  return (
    <ul className="fsc-list">
      {groups.map((g) => (
        <li key={g[0].out_id} className="fsc-card">
          <div className="fsc-top">
            <b className="fsc-game">{nameOf(g[0].out_bgg_name)}</b>
            <span className="fsc-date">{g[0].out_played_on}</span>
          </div>
          <ol className="fsc-rows">
            {g.map((p) => (
              <li key={p.out_id} className={p.out_me ? 'me' : ''}>
                <span className="fsc-rank">{p.out_rank}</span>
                <span className="fsc-name">
                  {p.out_name}
                  {p.out_me ? '（你）' : ''}
                </span>
                {parseScoreItems(p.out_items) ? (
                  <ScoreChip
                    className="fsc-score"
                    title={`${nameOf(p.out_bgg_name)}・${p.out_name}`}
                    total={Number(p.out_score)}
                    items={parseScoreItems(p.out_items)}
                  >
                    {fmt(p.out_score)}
                  </ScoreChip>
                ) : (
                  <span className="fsc-score">{fmt(p.out_score)}</span>
                )}
              </li>
            ))}
          </ol>
        </li>
      ))}
      {all.rows.length >= 500 && <li className="fsc-note">只顯示最近的 500 筆。</li>}
    </ul>
  )
}

// 「我的分數」整個畫面（俱樂部子畫面）：標題左上、搜尋與 ✕ 在右上
export function MyFinalScores({ boardGames, onBack }: { boardGames: BoardGame[]; onBack: () => void }) {
  const [query, setQuery] = useState('')
  return (
    <>
      <div className="mylist-backdrop" onClick={onBack} />
      <aside className="mylist-drawer club-stats" role="dialog" aria-label="我的分數">
        <div className="mylist-header mh-whead">
          <WindowHead
            title="我的分數"
            search={{ value: query, onChange: setQuery, placeholder: '搜尋遊戲名稱' }}
            onClose={onBack}
          />
        </div>
        <div className="mylist-body">
          <FinalScoresList mode="mine" enabled boardGames={boardGames} query={query} />
        </div>
      </aside>
    </>
  )
}
