import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BoardGame } from '../data/boardGames.generated'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/useSession'
import { todayLocal } from '../lib/useLoyalty'
import { ATTENDANCE_CONFIRMED_EVENT } from '../lib/useTodayTask'
import type { RatingsApi } from '../lib/useGameRatings'
import { useBackClose } from '../lib/useBackClose'
import { askConfirm } from '../lib/askConfirm'
import { TodayRatingModal } from './TodayRatingFlow'
import GameTable from './GameTable'
import AddToGatheringDialog, { type AddKind } from './AddToGatheringDialog'
import JoinLinkIcons from './JoinLinkIcons'
import '../styles/today-room.css'

// 今日聚會：我的俱樂部最上面的卡片＋房間視窗（第一版）
// 一律以聚會 id 為準（同一天可能有好幾場）；資料來自 get_my_gatherings（管理者看全部、玩家只看自己出席的）
// 與 get_gathering_detail（出席者與指定遊戲，名稱已依隱藏規則處理）。純前端、不新增資料表。

type TodayRow = {
  id: string
  gathered_on: string
  title: string | null
  attendee_count: number | string
  // 管理者按了「結束今天聚會」就有值：這場已移到歷史聚會
  ended_at?: string | null
}
type Person = { n: string; me: boolean; c?: string | null }
type RoomGame = { b: string; n: string | null }
type Detail = { attendees: Person[]; games: RoomGame[] }

const noopActive = () => {}

function rowLabel(row: TodayRow, index: number, total: number): string {
  const title = (row.title ?? '').trim()
  if (title) return title
  return total > 1 ? `今天的聚會（第 ${index + 1} 場）` : '今天的聚會'
}

function RoomDialog({
  gatheringId,
  label,
  detail,
  isAdmin,
  gameByName,
  boardGames,
  onReload,
  onClose,
  onMine,
  onPickRate,
  onEnded,
}: {
  gatheringId: string
  label: string
  detail: Detail | null
  isAdmin: boolean
  gameByName: Map<string, BoardGame>
  boardGames: BoardGame[]
  onReload: () => void
  onClose: () => void
  onMine: (list: string[]) => void
  onPickRate: () => void
  onEnded: () => void
}) {
  useBackClose(onClose)
  const [tableOpen, setTableOpen] = useState(false)
  // 〔使用者決定 2026-12-09〕聚會房間預設全螢幕，右上角可切回一般大小（不記住，每次進房都從全螢幕開始）
  const [full, setFull] = useState(true)
  // 管理者中途新增遊戲／成員（一開始沒設定到的遊戲、臨時加入的人）
  const [adding, setAdding] = useState<AddKind | null>(null)
  // 聚會連結：管理者在標題列按分享圖示，手機叫出分享選單、電腦複製
  const [joinToken, setJoinToken] = useState<string | null>(null)
  const [shareMsg, setShareMsg] = useState('')
  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    void supabase
      .from('gathering_checkins')
      .select('token')
      .eq('gathering_id', gatheringId)
      .maybeSingle()
      .then((res) => {
        if (!alive) return
        setJoinToken(res.error ? null : ((res.data as { token: string } | null)?.token ?? null))
      })
    return () => {
      alive = false
    }
  }, [isAdmin, gatheringId])
  const people = detail?.attendees ?? []
  const games = detail?.games ?? []

  // 結束今天聚會：這場移到歷史聚會，進行中的桌與計時器清空，終局分數保留；結束後不能再取消
  async function endDay() {
    const res = await supabase.from('game_tables').select('closed, final_at').eq('gathering_id', gatheringId)
    const rows = (res.data ?? []) as Array<{ closed: boolean; final_at: string | null }>
    // 打完（有終局記分板）或已結束的桌，分數已經存了；其餘的桌清掉就沒有分數
    const open = rows.filter((r) => !r.closed && r.final_at == null).length
    const text =
      (open > 0 ? `還有 ${open} 桌進行中，分數不會保留。` : '') +
      '結束後這場聚會會移到歷史聚會，不能再取消結束；每桌進行中的資料會清空，已存的終局分數、歷史設定與評分都會保留。'
    const ok = await askConfirm(text, { confirmText: '結束今天聚會', cancelText: '取消', danger: true })
    if (!ok) return
    const r = await supabase.rpc('end_gathering_day', { p_gathering: gatheringId })
    if (r.error) {
      setShareMsg('結束今天聚會失敗，請稍後再試。')
      return
    }
    onEnded()
  }

  return createPortal(
    <div className={`tr-backdrop tr-backdrop-x${full ? ' tr-full' : ''}`} onClick={full ? undefined : onClose}>
      <div
        className={`tr-sheet tr-sheet-x${full ? ' tr-full' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="今日聚會"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head">
          <div style={{ minWidth: 0 }}>
            <p className="tr-kicker">今日聚會</p>
            <p className="tr-sheet-title">{label}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isAdmin && !tableOpen && (
              <>
                <button type="button" className="tr-x" aria-label="新增遊戲" onClick={() => setAdding('game')}>
                  <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="7" width="18" height="12" rx="3" />
                    <path d="M8 10v6M5 13h6" />
                    <circle cx="16" cy="12" r="1" />
                    <circle cx="18.5" cy="14.5" r="1" />
                  </svg>
                </button>
                {joinToken ? (
                  <JoinLinkIcons token={joinToken} disabled={games.length === 0} />
                ) : (
                  <button
                    type="button"
                    className="tr-x"
                    aria-label="分享聚會連結"
                    onClick={() => setShareMsg('這場還沒有聚會連結，請到管理中心的聚會設定建立。')}
                  >
                    <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 15V3M8 7l4-4 4 4" />
                      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                    </svg>
                  </button>
                )}
              </>
            )}
            {isAdmin && !tableOpen && (
              <button type="button" className="tr-x" aria-label="結束今天聚會" onClick={() => void endDay()}>
                <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 21V4" />
                  <path d="M5 5h12l-2 4 2 4H5" />
                </svg>
              </button>
            )}
            <button type="button" className="tr-x" aria-label={full ? '縮小成一般大小' : '全螢幕'} aria-pressed={full} onClick={() => setFull((v) => !v)}>
              <svg width="1.1em" height="1.1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {full ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
              </svg>
            </button>
            <button type="button" className="tr-x" aria-label="關閉" onClick={onClose}>
              ✕
            </button>
          </div>
        </div>

        {shareMsg && <p className="tr-muted" aria-live="polite">{shareMsg}</p>}
        {!detail ? (
          <p className="tr-muted">讀取中，或你不在這場的出席名單上。</p>
        ) : (
          <>
            <GameTable
              gatheringId={gatheringId}
              isAdmin={isAdmin}
              games={games.map((game) => ({
                b: game.b,
                name: gameByName.get(game.b)?.name ?? game.n ?? game.b,
                slug: gameByName.get(game.b)?.coverSlug,
              }))}
              attendees={people.map((person) => person.n)}
              onActiveChange={setTableOpen}
              onMineGames={onMine}
            />

            {!tableOpen && (
              <>
            {!isAdmin && games.length > 0 && (
              <button
                type="button"
                className="tr-primary"
                onClick={onPickRate}
              >
                評分今天玩的遊戲
              </button>
            )}
              </>
            )}
          </>
        )}
      </div>
      {adding && (
        <AddToGatheringDialog
          kind={adding}
          gatheringId={gatheringId}
          boardGames={boardGames}
          onClose={() => setAdding(null)}
          onChanged={onReload}
        />
      )}
    </div>,
    document.body,
  )
}

export default function TodayGatherings({
  boardGames,
  ratings,
  isAdmin,
  autoOpenId = null,
  onAutoOpened,
  inlineWhenJoined = false,
  onJoinedChange,
  onSettledChange,
}: {
  boardGames: BoardGame[]
  ratings: RatingsApi
  isAdmin: boolean
  // 外部要求自動打開某一場的房間（建立聚會後選「進入房間」），打開後呼叫 onAutoOpened
  autoOpenId?: string | null
  onAutoOpened?: () => void
  // 聚會視窗用（一般出席者）：今天有「被加進桌」的聚會，直接在視窗內顯示封面與工具，不再列卡片
  inlineWhenJoined?: boolean
  // 回報「今天有沒有被加進任何一桌」，給聚會視窗決定要不要隱藏未來聚會
  onJoinedChange?: (joined: boolean) => void
  // 回報「今天有沒有被加進桌」是否已經查完；查完之前聚會視窗先不顯示未來聚會，避免畫面閃一下
  onSettledChange?: (settled: boolean) => void
}) {
  const session = useSession()
  const userId = session?.user?.id ?? null
  const [rows, setRows] = useState<TodayRow[]>([])
  const [rowsLoaded, setRowsLoaded] = useState(false)
  // loadJoined 已經查完的那一組聚會 id（和目前的 rowIdsKey 一樣才算查完）
  const [joinedFor, setJoinedFor] = useState<string | null>(null)
  // 管理者：聚會日已過、還有桌子沒結束也沒打完（分數還沒存）的場次，提醒去結束
  const [stale, setStale] = useState<Array<{ row: TodayRow; open: number }>>([])
  const [details, setDetails] = useState<Record<string, Detail | null>>({})
  const [roomId, setRoomId] = useState<string | null>(null)
  const [rate, setRate] = useState<{ games: string[]; initial: string[] } | null>(null)
  const [mineMap, setMineMap] = useState<Record<string, string[]>>({})
  const timerRef = useRef<number | null>(null)
  const [joinedIds, setJoinedIds] = useState<Set<string>>(() => new Set())
  const channelKey = useRef(Math.random().toString(36).slice(2))
  const rowIdsKey = rows.map((row) => row.id).join(',')
  const trackJoined = inlineWhenJoined && !isAdmin && !!userId

  const gameByName = useMemo(() => {
    const map = new Map<string, BoardGame>()
    for (const game of boardGames) map.set(game.bggName, game)
    return map
  }, [boardGames])

  const load = useCallback(async () => {
    if (!userId) {
      setRows([])
      setRowsLoaded(true)
      return
    }
    const today = todayLocal()
    const res = await supabase.rpc('get_my_gatherings')
    if (res.error) return
    const all = (res.data ?? []) as TodayRow[]
    const list = all.filter((row) => row.gathered_on === today && !row.ended_at).reverse()
    const next: Record<string, Detail | null> = {}
    await Promise.all(
      list.map(async (row) => {
        const d = await supabase.rpc('get_gathering_detail', { p_gathering: row.id })
        next[row.id] = d.error ? null : ((d.data as Detail | null) ?? null)
      }),
    )
    // 忘記按「結束這桌」：過了聚會日、桌子還沒結束也沒打完，管理者打開網站就會看到提醒
    let staleList: Array<{ row: TodayRow; open: number }> = []
    if (isAdmin) {
      const olds = all.filter((row) => row.gathered_on < today && !row.ended_at).slice(0, 10)
      if (olds.length > 0) {
        const t = await supabase
          .from('game_tables')
          .select('gathering_id, closed, final_at, phase')
          .in('gathering_id', olds.map((row) => row.id))
        const open = new Map<string, number>()
        for (const x of (t.data ?? []) as Array<{ gathering_id: string; closed: boolean; final_at: string | null; phase: string }>) {
          if (x.phase === 'play' && !x.closed && x.final_at == null) open.set(x.gathering_id, (open.get(x.gathering_id) ?? 0) + 1)
        }
        staleList = olds.filter((row) => open.has(row.id)).map((row) => ({ row, open: open.get(row.id) ?? 0 }))
        await Promise.all(
          staleList.map(async ({ row }) => {
            const d = await supabase.rpc('get_gathering_detail', { p_gathering: row.id })
            next[row.id] = d.error ? null : ((d.data as Detail | null) ?? null)
          }),
        )
      }
    }
    setStale(staleList)
    setRows(list)
    setDetails(next)
    setRowsLoaded(true)
  }, [userId, isAdmin])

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
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      window.removeEventListener(ATTENDANCE_CONFIRMED_EVENT, handleConfirmed)
    }
  }, [load])

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  // 今天有沒有被加進桌：玩家格綁定我的帳號、且已開始（phase = play）的桌
  const loadJoined = useCallback(async () => {
    if (!trackJoined || !userId || !rowIdsKey) {
      setJoinedIds((prev) => (prev.size === 0 ? prev : new Set()))
      setJoinedFor(rowIdsKey)
      return
    }
    const tr = await supabase
      .from('game_tables')
      .select('id, gathering_id, phase')
      .in('gathering_id', rowIdsKey.split(','))
    if (tr.error) return
    const tables = ((tr.data ?? []) as Array<{ id: string; gathering_id: string; phase: string }>).filter(
      (t) => t.phase === 'play',
    )
    let next = new Set<string>()
    if (tables.length > 0) {
      const pr = await supabase
        .from('game_table_players')
        .select('table_id')
        .in(
          'table_id',
          tables.map((t) => t.id),
        )
        .eq('user_id', userId)
      if (pr.error) return
      const mine = new Set(((pr.data ?? []) as Array<{ table_id: string }>).map((p) => p.table_id))
      next = new Set(tables.filter((t) => mine.has(t.id)).map((t) => t.gathering_id))
    }
    setJoinedIds((prev) =>
      prev.size === next.size && [...next].every((id) => prev.has(id)) ? prev : next,
    )
    setJoinedFor(rowIdsKey)
  }, [trackJoined, userId, rowIdsKey])

  useEffect(() => {
    void loadJoined()
    if (!trackJoined) return
    let timer: number | null = null
    const refresh = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = window.setTimeout(() => void loadJoined(), 400)
    }
    function handleVisible() {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', handleVisible)
    // 管理者把我加進桌時，這邊即時變成可用（沒有過濾，變動後重讀）
    const channel = supabase
      .channel(`today-joined-${channelKey.current}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_table_players' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_tables' }, refresh)
      .subscribe()
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', handleVisible)
      void supabase.removeChannel(channel)
    }
  }, [loadJoined, trackJoined])

  // 被加進桌、且這場的資料已讀到的聚會 → 直接在視窗內顯示封面與工具
  const inlineIds = useMemo(() => {
    const ids = new Set<string>()
    if (!trackJoined) return ids
    for (const id of joinedIds) if (details[id]) ids.add(id)
    return ids
  }, [trackJoined, joinedIds, details])
  const inlineCount = inlineIds.size
  const settled = !trackJoined || (rowsLoaded && joinedFor === rowIdsKey && [...joinedIds].every((id) => details[id]))
  useEffect(() => {
    onJoinedChange?.(inlineCount > 0)
  }, [inlineCount, onJoinedChange])
  useEffect(() => {
    onSettledChange?.(settled)
  }, [settled, onSettledChange])

  useEffect(() => {
    if (!autoOpenId) return
    if (!rows.some((row) => row.id === autoOpenId)) return
    setRoomId(autoOpenId)
    onAutoOpened?.()
  }, [autoOpenId, rows, onAutoOpened])

  const roomIndex = roomId ? rows.findIndex((row) => row.id === roomId) : -1
  const staleRoom = roomId ? (stale.find((x) => x.row.id === roomId)?.row ?? null) : null
  const room = roomIndex >= 0 ? rows[roomIndex] : staleRoom

  const setMine = useCallback((id: string, list: string[]) => {
    setMineMap((cur) => (cur[id]?.join('|') === list.join('|') ? cur : { ...cur, [id]: list }))
  }, [])
  // 兩個視窗接力：先關房間視窗，稍等一下再開評分視窗，避免同時改瀏覽紀錄
  // initial＝評分視窗一開始就勾選的遊戲：今天的遊戲全勾，只有管理者沒把我加進去的那款不勾（由 GameTable 回報）
  function openRate(games: string[], initial: string[]) {
    setRoomId(null)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setRate({ games, initial }), 350)
  }
  function pickRate(id: string) {
    const list = (details[id]?.games ?? []).map((game) => game.b)
    // GameTable 還沒回報前（mineMap 沒這場）一律全勾
    openRate(list, mineMap[id] ?? list)
  }

  return (
    <>
      {isAdmin && stale.length > 0 && (
        <div className="tr-card tr-card-x">
          <p className="tr-card-title">還有桌子沒結束</p>
          <div className="tr-card-list">
            {stale.map(({ row, open }) => (
              <button key={row.id} type="button" className="tr-card-item" onClick={() => setRoomId(row.id)}>
                <span className="tr-card-text">
                  <b>{row.gathered_on.replaceAll('-', '/')} 的聚會</b>
                  <span>還有 {open} 桌沒結束，結束後才會存分數</span>
                </span>
                <span className="tr-card-go" aria-hidden="true">
                  進入 ›
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {userId && settled && rows.some((row) => !inlineIds.has(row.id)) && (
        <div className="tr-card tr-card-x">
          <p className="tr-card-title">今日聚會</p>
          <div className="tr-card-list">
            {rows.map((row, index) => {
              if (inlineIds.has(row.id)) return null
              const detail = details[row.id] ?? null
              const count = detail ? detail.attendees.length : Number(row.attendee_count)
              const gameCount = detail ? detail.games.length : 0
              return (
                <button
                  key={row.id}
                  type="button"
                  className="tr-card-item"
                  onClick={() => setRoomId(row.id)}
                >
                  <span className="tr-card-text">
                    <b>{rowLabel(row, index, rows.length)}</b>
                    <span>
                      {count} 人出席・{gameCount} 款遊戲
                    </span>
                  </span>
                  <span className="tr-card-go" aria-hidden="true">
                    進入 ›
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      {rows.map((row, index) => {
        const detail = details[row.id] ?? null
        if (!inlineIds.has(row.id) || !detail) return null
        return (
          <div key={row.id} className="gd-inline-room">
            <p className="gd-inline-title">{rowLabel(row, index, rows.length)}</p>
            <GameTable
              gatheringId={row.id}
              isAdmin={false}
              games={detail.games.map((game) => ({
                b: game.b,
                name: gameByName.get(game.b)?.name ?? game.n ?? game.b,
                slug: gameByName.get(game.b)?.coverSlug,
              }))}
              attendees={detail.attendees.map((person) => person.n)}
              onActiveChange={noopActive}
              onMineGames={(list) => setMine(row.id, list)}
            />
            {detail.games.length > 0 && (
              <button type="button" className="tr-primary" onClick={() => pickRate(row.id)}>
                評分今天玩的遊戲
              </button>
            )}
          </div>
        )
      })}
      {room && (
        <RoomDialog
          gatheringId={room.id}
          label={roomIndex >= 0 ? rowLabel(room, roomIndex, rows.length) : `${room.gathered_on.replaceAll('-', '/')} 的聚會`}
          detail={details[room.id] ?? null}
          isAdmin={isAdmin}
          gameByName={gameByName}
          boardGames={boardGames}
          onReload={() => void load()}
          onClose={() => {
            setRoomId(null)
            void load()
          }}
          onMine={(list) => setMine(room.id, list)}
          onPickRate={() => pickRate(room.id)}
          onEnded={() => {
            setRoomId(null)
            void load()
          }}
        />
      )}
      {rate && (
        <TodayRatingModal
          games={rate.games}
          initialPicked={rate.initial}
          boardGames={boardGames}
          ratings={ratings}
          onClose={() => {
            setRate(null)
            void load()
          }}
        />
      )}
    </>
  )
}
