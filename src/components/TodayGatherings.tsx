import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BoardGame } from '../data/boardGames.generated'
import { supabase } from '../lib/supabase'
import { useSession } from '../lib/useSession'
import { todayLocal } from '../lib/useLoyalty'
import { ATTENDANCE_CONFIRMED_EVENT } from '../lib/useTodayTask'
import type { RatingsApi } from '../lib/useGameRatings'
import { useBackClose } from '../lib/useBackClose'
import { TodayRatingModal } from './TodayRatingFlow'
import RoomTimer from './RoomTimer'
import GameTable from './GameTable'
import '../styles/today-room.css'
import '../styles/rate-pick.css'

// 今日聚會：我的俱樂部最上面的卡片＋房間視窗（第一版）
// 一律以聚會 id 為準（同一天可能有好幾場）；資料來自 get_my_gatherings（管理者看全部、玩家只看自己出席的）
// 與 get_gathering_detail（出席者與指定遊戲，名稱已依隱藏規則處理）。純前端、不新增資料表。

type TodayRow = {
  id: string
  gathered_on: string
  title: string | null
  attendee_count: number | string
}
type Person = { n: string; me: boolean; c?: string | null }
type RoomGame = { b: string; n: string | null }
type Detail = { attendees: Person[]; games: RoomGame[] }

const noopActive = () => {}

// 評分前先勾選今天有玩的遊戲：有被加進遊戲房間的自動勾選，沒開房間的讓使用者自己勾
function RatePick({
  games,
  mine,
  onClose,
  onConfirm,
}: {
  games: Array<{ b: string; name: string }>
  mine: string[]
  onClose: () => void
  onConfirm: (picked: string[]) => void
}) {
  useBackClose(onClose)
  const [sel, setSel] = useState<string[]>(() => mine.filter((b) => games.some((g) => g.b === b)))
  return createPortal(
    <div className="rp-backdrop" onClick={onClose}>
      <div className="rp-sheet" role="dialog" aria-modal="true" aria-label="勾選今天玩的遊戲" onClick={(event) => event.stopPropagation()}>
        <div className="rp-head">
          <p className="rp-title">今天玩了哪些遊戲？</p>
          <button type="button" className="rp-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="rp-hint">有進遊戲房間的已自動勾選；沒開房間的請自己勾。</p>
        <ul className="rp-list">
          {games.map((g) => {
            const on = sel.includes(g.b)
            return (
              <li key={g.b}>
                <button
                  type="button"
                  className={on ? 'on' : ''}
                  aria-pressed={on}
                  onClick={() => setSel((cur) => (cur.includes(g.b) ? cur.filter((b) => b !== g.b) : [...cur, g.b]))}
                >
                  <span className="rp-ck" aria-hidden="true">{on ? '✓' : ''}</span>
                  <span className="rp-name">{g.name}</span>
                  {mine.includes(g.b) && <small>已加入房間</small>}
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className="rp-go" disabled={sel.length === 0} onClick={() => onConfirm(games.map((g) => g.b).filter((b) => sel.includes(b)))}>
          開始評分（{sel.length}）
        </button>
      </div>
    </div>,
    document.body,
  )
}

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
  onClose,
  onRate,
  onMine,
  onPickRate,
}: {
  gatheringId: string
  label: string
  detail: Detail | null
  isAdmin: boolean
  gameByName: Map<string, BoardGame>
  onClose: () => void
  onRate: (games: string[]) => void
  onMine: (list: string[]) => void
  onPickRate: () => void
}) {
  useBackClose(onClose)
  const [tableOpen, setTableOpen] = useState(false)
  const people = detail?.attendees ?? []
  const games = detail?.games ?? []

  return createPortal(
    <div className="tr-backdrop tr-backdrop-x" onClick={onClose}>
      <div
        className="tr-sheet tr-sheet-x"
        role="dialog"
        aria-modal="true"
        aria-label="今日聚會"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="tr-sheet-head">
          <div>
            <p className="tr-kicker">今日聚會</p>
            <p className="tr-sheet-title">{label}</p>
          </div>
          <button type="button" className="tr-x" aria-label="關閉" onClick={onClose}>
            ✕
          </button>
        </div>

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
              onRate={onRate}
              onMineGames={onMine}
            />

            {!tableOpen && (
              <>
            <RoomTimer gatheringId={gatheringId} isAdmin={isAdmin} />

            <p className="tr-section">出席（{people.length}）</p>
            <ul className="tr-chips">
              {people.map((person, index) => (
                <li key={index} className={person.me ? 'me' : ''}>
                  {person.n}
                  {isAdmin && person.c && person.c !== person.n ? <small>{person.c}</small> : null}
                </li>
              ))}
            </ul>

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
}) {
  const session = useSession()
  const userId = session?.user?.id ?? null
  const [rows, setRows] = useState<TodayRow[]>([])
  const [details, setDetails] = useState<Record<string, Detail | null>>({})
  const [roomId, setRoomId] = useState<string | null>(null)
  const [rateGames, setRateGames] = useState<string[] | null>(null)
  const [mineMap, setMineMap] = useState<Record<string, string[]>>({})
  const [pickId, setPickId] = useState<string | null>(null)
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
      return
    }
    const today = todayLocal()
    const res = await supabase.rpc('get_my_gatherings')
    if (res.error) return
    const list = ((res.data ?? []) as TodayRow[])
      .filter((row) => row.gathered_on === today)
      .reverse()
    const next: Record<string, Detail | null> = {}
    await Promise.all(
      list.map(async (row) => {
        const d = await supabase.rpc('get_gathering_detail', { p_gathering: row.id })
        next[row.id] = d.error ? null : ((d.data as Detail | null) ?? null)
      }),
    )
    setRows(list)
    setDetails(next)
  }, [userId])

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
  useEffect(() => {
    onJoinedChange?.(inlineCount > 0)
  }, [inlineCount, onJoinedChange])

  useEffect(() => {
    if (!autoOpenId) return
    if (!rows.some((row) => row.id === autoOpenId)) return
    setRoomId(autoOpenId)
    onAutoOpened?.()
  }, [autoOpenId, rows, onAutoOpened])

  const roomIndex = roomId ? rows.findIndex((row) => row.id === roomId) : -1
  const room = roomIndex >= 0 ? rows[roomIndex] : null

  const setMine = useCallback((id: string, list: string[]) => {
    setMineMap((cur) => (cur[id]?.join('|') === list.join('|') || (!cur[id] && list.length === 0) ? cur : { ...cur, [id]: list }))
  }, [])
  // 選完遊戲後接力開評分：先關選單，稍等再開評分視窗
  function confirmPick(picked: string[]) {
    setPickId(null)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => startRate(picked), 350)
  }

  // 兩個視窗接力：先關房間視窗，稍等一下再開評分視窗，避免同時改瀏覽紀錄
  function startRate(games: string[]) {
    setRoomId(null)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setRateGames(games), 350)
  }

  return (
    <>
      {userId && rows.some((row) => !inlineIds.has(row.id)) && (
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
              onRate={startRate}
              onMineGames={(list) => setMine(row.id, list)}
            />
            {detail.games.length > 0 && (
              <button type="button" className="tr-primary" onClick={() => setPickId(row.id)}>
                評分今天玩的遊戲
              </button>
            )}
          </div>
        )
      })}
      {room && (
        <RoomDialog
          gatheringId={room.id}
          label={rowLabel(room, roomIndex, rows.length)}
          detail={details[room.id] ?? null}
          isAdmin={isAdmin}
          gameByName={gameByName}
          onClose={() => setRoomId(null)}
          onRate={startRate}
          onMine={(list) => setMine(room.id, list)}
          onPickRate={() => setPickId(room.id)}
        />
      )}
      {pickId && details[pickId] && (
        <RatePick
          games={(details[pickId]?.games ?? []).map((game) => ({
            b: game.b,
            name: gameByName.get(game.b)?.name ?? game.n ?? game.b,
          }))}
          mine={mineMap[pickId] ?? []}
          onClose={() => setPickId(null)}
          onConfirm={confirmPick}
        />
      )}
      {rateGames && (
        <TodayRatingModal
          games={rateGames}
          boardGames={boardGames}
          ratings={ratings}
          onClose={() => {
            setRateGames(null)
            void load()
          }}
        />
      )}
    </>
  )
}
