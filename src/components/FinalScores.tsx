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

function useIsAdmin(enabled: boolean): boolean {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let dead = false
    void supabase.rpc('is_admin').then((res) => {
      if (!dead) setOk(!res.error && res.data === true)
    })
    return () => {
      dead = true
    }
  }, [enabled])
  return ok
}

function useFinalRows<T>(fn: 'get_my_final_scores' | 'get_game_final_scores', enabled: boolean) {
  const [rows, setRows] = useState<T[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const [reloadKey, setReloadKey] = useState(0)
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
  }, [fn, enabled, reloadKey])
  return { rows, status, reload: () => setReloadKey((k) => k + 1) }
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
  const isAdmin = useIsAdmin(enabled && mode === 'all')
  const [editMode, setEditMode] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [scoreText, setScoreText] = useState('')
  const [reason, setReason] = useState('')
  const [delId, setDelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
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

  // 排行榜：每款遊戲一張卡，只列分數最高的前三位（不顯示名次）；管理員編輯模式列出該款全部
  const groups = useMemo(() => {
    const byGame = new Map<string, AllRow[]>()
    for (const r of all.rows) {
      const list = byGame.get(r.out_bgg_name)
      if (list) list.push(r)
      else byGame.set(r.out_bgg_name, [r])
    }
    const out: { bgg: string; rows: AllRow[] }[] = []
    for (const [bgg, rows] of byGame) {
      if (
        keyword &&
        !norm(nameOf(bgg)).includes(keyword) &&
        !norm(bgg).includes(keyword) &&
        !rows.some((p) => norm(p.out_name).includes(keyword))
      )
        continue
      out.push({ bgg, rows: [...rows].sort((x, y) => Number(y.out_score) - Number(x.out_score)) })
    }
    return out.sort((x, y) => nameOf(x.bgg).localeCompare(nameOf(y.bgg), 'zh-Hant'))
  }, [all.rows, keyword, nameOf])

  const saveEdit = async (id: string) => {
    const n = Number(scoreText)
    if (scoreText.trim() === '' || !Number.isFinite(n)) {
      setMsg('請輸入數字分數')
      return
    }
    setBusy(true)
    const { error } = await supabase.rpc('admin_edit_final_score', { p_id: id, p_score: n, p_reason: reason.trim() || null })
    setBusy(false)
    if (error) {
      setMsg('儲存失敗：' + error.message)
      return
    }
    setMsg('')
    setEditId(null)
    all.reload()
  }
  const doDelete = async (id: string) => {
    setBusy(true)
    const { error } = await supabase.rpc('admin_delete_final_score', { p_id: id, p_reason: null })
    setBusy(false)
    if (error) {
      setMsg('刪除失敗：' + error.message)
      return
    }
    setMsg('')
    setDelId(null)
    all.reload()
  }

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
      {isAdmin && (
        <li className="fsc-adminbar">
          <button
            type="button"
            className={`fsc-edit-toggle${editMode ? ' on' : ''}`}
            aria-label={editMode ? '結束編輯' : '編輯分數'}
            onClick={() => {
              setEditMode((v) => !v)
              setEditId(null)
              setDelId(null)
              setMsg('')
            }}
          >
            {editMode ? '完成' : '✎ 編輯'}
          </button>
          {msg && <span className="fsc-msg">{msg}</span>}
        </li>
      )}
      {groups.map((g) => (
        <li key={g.bgg} className="fsc-card">
          <div className="fsc-top">
            <b className="fsc-game">{nameOf(g.bgg)}</b>
          </div>
          <ul className="fsc-rows">
            {(editMode ? g.rows : g.rows.slice(0, 3)).map((p) => (
              <li key={p.out_id} className={p.out_me ? 'me' : ''}>
                <span className="fsc-name">
                  {p.out_name}
                  {p.out_me ? '（你）' : ''}
                  <small className="fsc-date">{p.out_played_on}</small>
                </span>
                {editId === p.out_id ? (
                  <span className="fsc-editform">
                    <input
                      type="number"
                      inputMode="decimal"
                      className="fsc-input"
                      value={scoreText}
                      onChange={(e) => setScoreText(e.target.value)}
                      aria-label="新總分"
                    />
                    <input
                      type="text"
                      className="fsc-input"
                      value={reason}
                      maxLength={60}
                      placeholder="原因（選填）"
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <button type="button" disabled={busy} onClick={() => void saveEdit(p.out_id)}>
                      儲存
                    </button>
                    <button type="button" disabled={busy} onClick={() => setEditId(null)}>
                      取消
                    </button>
                  </span>
                ) : delId === p.out_id ? (
                  <span className="fsc-editform">
                    <span className="fsc-confirm">
                      刪除「{p.out_name}」在「{nameOf(p.out_bgg_name)}」的 {fmt(p.out_score)} 分？刪了無法還原
                    </span>
                    <button type="button" disabled={busy} onClick={() => void doDelete(p.out_id)}>
                      確定刪除
                    </button>
                    <button type="button" disabled={busy} onClick={() => setDelId(null)}>
                      取消
                    </button>
                  </span>
                ) : (
                  <>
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
                    {editMode && (
                      <span className="fsc-actions">
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(p.out_id)
                            setDelId(null)
                            setScoreText(String(Number(p.out_score)))
                            setReason('')
                            setMsg('')
                          }}
                        >
                          編輯
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDelId(p.out_id)
                            setEditId(null)
                            setMsg('')
                          }}
                        >
                          刪除
                        </button>
                      </span>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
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
