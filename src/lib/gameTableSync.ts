import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { parseRows, type SheetRow } from './scoreSheet'
import { hasStartFlow, officialKinds, type OfficialKind } from '../data/component/officialTools'
import {
  ALL_TOOLS,
  clampValue,
  type Draft,
  type GameTableData,
  type SeatInfo,
  type TablePlayer,
  totalOf,
  cellValue,
  type TableTool,
  type ValueMap,
} from './gameTable'
import { getMyTv, setPresenceAll, subscribeMyTv, type TvPresence } from './scoreReveal'

// 遊戲桌同步版（4b-1）：讀 game_tables／game_table_players／game_table_values，
// 寫入一律走資料庫函式（game_table_*），用 Supabase Realtime 讓每支手機即時看到變動。
// 數字（資源、計分、持有）是「先改畫面、再寫資料庫」，連點時只送最新的一次，不會倒退。

export type ValueKind = 'res' | 'score' | 'hold'

type TableRow = {
  id: string
  gathering_id: string
  title: string
  bgg_name: string | null
  phase: string
  closed: boolean
  tools: string[]
  disabled: string[]
  res_rows: unknown
  score_rows: unknown
  hold_sets: string[]
  official?: string[] | null
  rounds_left?: number | null
  final_at?: string | null
  turn_order?: string[] | null
  turn_idx?: number | null
  round_no?: number | null
  turn_seq?: number | null
  seat_info?: unknown
  expansions?: string[] | null
  start_done?: boolean | null
  created_at: string
}
type PlayerRow = { id: string; table_id: string; name: string; user_id: string | null; sort_order: number; role_key?: string | null }
type ValueRow = { table_id: string; player_id: string; kind: ValueKind; item_id: string; value: number }

type Pending = { value: number; table: string; player: string; kind: ValueKind; item: string }

export type SetupPatch = Partial<{
  closed: boolean
  tools: TableTool[]
  disabled: TableTool[]
  resRows: SheetRow[]
  scoreRows: SheetRow[]
  holdSets: string[]
  official: OfficialKind[]
}>

export type RoomTablesApi = {
  tables: GameTableData[]
  loaded: boolean
  error: string
  clearError: () => void
  setValue: (playerId: string, kind: ValueKind, item: string, value: number) => void
  createFromDraft: (d: Draft) => Promise<{ id: string | null; message: string }>
  saveSetup: (t: GameTableData, patch: SetupPatch) => Promise<boolean>
  addPlayer: (tableId: string, name: string, userId: string | null) => Promise<boolean>
  updatePlayer: (p: TablePlayer, patch: { name?: string; userId?: string | null }) => Promise<boolean>
  // 成員改自己那一格的玩家名（只改名字，資料庫只允許綁定自己帳號的那一格）
  renameSelf: (playerId: string, name: string) => Promise<boolean>
  // 角色／家族：roleKey 為 null＝取消；本人改自己那格、管理者改任何一格
  setRole: (playerId: string, roleKey: string | null) => Promise<boolean>
  removePlayer: (playerId: string) => Promise<boolean>
  deleteTable: (tableId: string) => Promise<boolean>
  // 回合計數器：order＝玩家格 id 依輪流順序、current＝現在輪到第幾位（0 起算）、rounds＝倒數回合（null＝不倒數、0＝馬上終局）
  roundSetup: (tableId: string, order: string[], current: number, rounds: number | null) => Promise<boolean>
  endTurn: (tableId: string) => Promise<boolean>
  roundAgain: (tableId: string, rounds: number) => Promise<boolean>
  roundClear: (tableId: string) => Promise<boolean>
  // 6-2 起始玩家與順位：seatOpen＝管理者開始（start＝爬梯子抽出的玩家格 id，null＝不抽；重抽重選也呼叫它）、
  // pickSeat＝選自己的順位（n 為 null＝取消）、seatDone＝管理者確定
  seatOpen: (tableId: string, start: string | null) => Promise<boolean>
  pickSeat: (tableId: string, playerId: string, n: number | null) => Promise<boolean>
  seatDone: (tableId: string) => Promise<boolean>
  // 規則 208 開桌流程（管理者專用）：勾擴充（[]＝問過沒勾）、結束流程（done＝true 才出現基礎資源）
  setExpansions: (tableId: string, list: string[]) => Promise<boolean>
  setStartDone: (tableId: string, done: boolean) => Promise<boolean>
  // 終局分數自動存（只有管理者；同一桌重存＝整桌覆蓋，名次由資料庫算）
  saveFinal: (t: GameTableData) => Promise<boolean>
  clearFinal: (tableId: string) => Promise<boolean>
}

function keyOf(player: string, kind: string, item: string): string {
  return `${player}|${kind}|${item}`
}

function explain(message: string): string {
  if (message.includes('table closed')) return '這桌已經結束，不能再改了。'
  if (message.includes('not your slot')) return '這一格不是你的，只有管理者或本人能改。'
  if (message.includes('no countdown')) return '還沒設定倒數回合。'
  if (message.includes('bad order')) return '玩家順序不正確：要 1～12 位、不能重複，而且都要是這桌的玩家。'
  if (message.includes('bad current')) return '「現在輪到誰」不在玩家順序裡。'
  if (message.includes('no order')) return '還沒設定玩家順序。'
  if (message.includes('not your turn')) return '現在不是你的回合。'
  if (message.includes('already final')) return '已經終局了。'
  if (message.includes('bad rounds')) return '回合數要 0～99。'
  if (message.includes('admin only')) return '只有管理者能做這個操作。'
  if (message.includes('not signed in')) return '請先登入。'
  if (message.includes('too many tables')) return '這場聚會的遊戲桌已達 10 桌上限。'
  if (message.includes('too many players')) return '這桌玩家已達 12 位上限。'
  if (message.includes('user not in gathering')) return '這位不在這場聚會的出席名單上。'
  if (message.includes('bad title')) return '遊戲名稱要 1～40 個字。'
  if (message.includes('bad name')) return '玩家名稱要 1～20 個字。'
  if (message.includes('not your seat')) return '這不是你的玩家格，只有本人能改自己的名字。'
  if (message.includes('role taken')) return '這個角色已經被別人選走了。'
  if (message.includes('vip only')) return '只有 VIP 可以改玩家名稱。'
  if (message.includes('duplicate key')) return '這個帳號已經綁在這桌的另一格了。'
  return '操作失敗，請稍後再試。'
}

function toolList(raw: unknown): TableTool[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((x): x is TableTool => ALL_TOOLS.includes(x as TableTool))
}

function buildTables(
  tableRows: TableRow[],
  playerRows: PlayerRow[],
  valueRows: Record<string, ValueRow>,
): GameTableData[] {
  const playersBy = new Map<string, PlayerRow[]>()
  for (const p of playerRows) {
    const list = playersBy.get(p.table_id)
    if (list) list.push(p)
    else playersBy.set(p.table_id, [p])
  }
  const valuesBy = new Map<string, ValueRow[]>()
  for (const v of Object.values(valueRows)) {
    const list = valuesBy.get(v.table_id)
    if (list) list.push(v)
    else valuesBy.set(v.table_id, [v])
  }
  return tableRows
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((t): GameTableData => {
      const players: TablePlayer[] = (playersBy.get(t.id) ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order || a.id.localeCompare(b.id))
        .map((p) => ({ id: p.id, name: p.name, left: false, userId: p.user_id, sort: p.sort_order, roleKey: p.role_key ?? null }))
      const res: ValueMap = {}
      const scores: ValueMap = {}
      const holdings: ValueMap = {}
      for (const v of valuesBy.get(t.id) ?? []) {
        if (v.kind === 'hold' && v.value <= 0) continue
        const target = v.kind === 'res' ? res : v.kind === 'score' ? scores : holdings
        const bucket = target[v.player_id] ?? (target[v.player_id] = {})
        bucket[v.item_id] = v.value
      }
      return {
        id: t.id,
        title: t.title,
        bggName: t.bgg_name,
        createdAt: new Date(t.created_at).getTime(),
        phase: t.phase === 'play' ? 'play' : 'setup',
        closed: t.closed,
        tools: toolList(t.tools),
        disabled: toolList(t.disabled),
        players,
        resRows: parseRows(t.res_rows),
        scoreRows: parseRows(t.score_rows),
        res,
        scores,
        holdings,
        holdSets: Array.isArray(t.hold_sets) ? t.hold_sets.filter((x) => typeof x === 'string') : [],
        official: Array.isArray(t.official)
          ? t.official.filter((x): x is OfficialKind => x === 'resource' || x === 'score' || x === 'dice')
          : [],
        roundsLeft: typeof t.rounds_left === 'number' ? t.rounds_left : null,
        finalAt: t.final_at ? new Date(t.final_at).getTime() : null,
        turnOrder: Array.isArray(t.turn_order) ? t.turn_order.filter((x) => typeof x === 'string') : [],
        turnIdx: typeof t.turn_idx === 'number' ? t.turn_idx : 0,
        roundNo: typeof t.round_no === 'number' ? t.round_no : 1,
        turnSeq: typeof t.turn_seq === 'number' ? t.turn_seq : 0,
        seatInfo: cleanSeat(t.seat_info),
        expansions: Array.isArray(t.expansions) ? t.expansions.filter((x): x is string => typeof x === 'string') : null,
        startDone: t.start_done !== false,
      }
    })
}

function cleanSeat(raw: unknown): SeatInfo | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const picks: Record<string, number> = {}
  if (typeof r.picks === 'object' && r.picks !== null) {
    for (const [k, v] of Object.entries(r.picks as Record<string, unknown>)) if (typeof v === 'number') picks[k] = v
  }
  return { open: r.open === true, done: r.done === true, start: typeof r.start === 'string' ? r.start : null, picks }
}

// 上次讀到的桌子（記在記憶體）：再開同一場聚會的房間時先畫出來，封面的「進行中」不用等資料庫；背景照常重讀更新
const roomCache = new Map<string, { t: TableRow[]; p: PlayerRow[]; v: Record<string, ValueRow> }>()

export function useRoomTables(gatheringId: string): RoomTablesApi {
  const [tableRows, setTableRows] = useState<TableRow[]>(() => roomCache.get(gatheringId)?.t ?? [])
  const [playerRows, setPlayerRows] = useState<PlayerRow[]>(() => roomCache.get(gatheringId)?.p ?? [])
  const [valueRows, setValueRows] = useState<Record<string, ValueRow>>(() => roomCache.get(gatheringId)?.v ?? {})
  const [loaded, setLoaded] = useState(() => roomCache.has(gatheringId))
  const [error, setError] = useState('')
  const pending = useRef(new Map<string, Pending>())
  const idsRef = useRef(new Set<string>())
  const playerTable = useRef(new Map<string, string>())
  const seq = useRef(0)

  useEffect(() => {
    playerTable.current = new Map(playerRows.map((p) => [p.id, p.table_id]))
  }, [playerRows])

  // 讀完之後，桌子有變動就更新快取
  useEffect(() => {
    if (loaded) roomCache.set(gatheringId, { t: tableRows, p: playerRows, v: valueRows })
  }, [loaded, gatheringId, tableRows, playerRows, valueRows])

  const load = useCallback(async () => {
    const mine = (seq.current += 1)
    const tr = await supabase
      .from('game_tables')
      .select('*')
      .eq('gathering_id', gatheringId)
      .order('created_at', { ascending: true })
    if (mine !== seq.current) return
    if (tr.error) {
      setError('讀取遊戲桌失敗，請稍後再試。')
      setLoaded(true)
      return
    }
    const trs = (tr.data ?? []) as TableRow[]
    const ids = trs.map((t) => t.id)
    let prs: PlayerRow[] = []
    const vmap: Record<string, ValueRow> = {}
    if (ids.length > 0) {
      const pr = await supabase.from('game_table_players').select('*').in('table_id', ids)
      if (mine !== seq.current) return
      if (pr.error) {
        setError('讀取遊戲桌失敗，請稍後再試。')
        setLoaded(true)
        return
      }
      prs = (pr.data ?? []) as PlayerRow[]
      for (let from = 0; ; from += 1000) {
        const vr = await supabase
          .from('game_table_values')
          .select('*')
          .in('table_id', ids)
          .order('player_id')
          .order('kind')
          .order('item_id')
          .range(from, from + 999)
        if (mine !== seq.current) return
        if (vr.error) {
          setError('讀取遊戲桌失敗，請稍後再試。')
          setLoaded(true)
          return
        }
        const rows = (vr.data ?? []) as ValueRow[]
        for (const v of rows) vmap[keyOf(v.player_id, v.kind, v.item_id)] = v
        if (rows.length < 1000) break
      }
    }
    // 還沒送出去的本機數字優先，免得讀回來的舊值蓋掉剛按的
    for (const [key, e] of pending.current) {
      vmap[key] = { table_id: e.table, player_id: e.player, kind: e.kind, item_id: e.item, value: e.value }
    }
    idsRef.current = new Set(ids)
    setTableRows(trs)
    setPlayerRows(prs)
    setValueRows(vmap)
    setError('')
    setLoaded(true)
  }, [gatheringId])

  useEffect(() => {
    void load()
    let subscribed = false
    let tracked = false
    const channel = supabase
      .channel(`game-tables-${gatheringId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_tables' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as { id?: string }).id
          if (!id || !idsRef.current.has(id)) return
          idsRef.current.delete(id)
          setTableRows((cur) => cur.filter((t) => t.id !== id))
          setPlayerRows((cur) => cur.filter((p) => p.table_id !== id))
          setValueRows((cur) => {
            const next: Record<string, ValueRow> = {}
            for (const [k, v] of Object.entries(cur)) if (v.table_id !== id) next[k] = v
            return next
          })
          return
        }
        const row = payload.new as unknown as TableRow
        if (row.gathering_id !== gatheringId) return
        idsRef.current.add(row.id)
        // 用「合併」而不是整列取代：資料庫有時不會把沒改的長欄位再傳一次
        setTableRows((cur) =>
          cur.some((t) => t.id === row.id) ? cur.map((t) => (t.id === row.id ? { ...t, ...row } : t)) : [...cur, row],
        )
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_table_players' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const id = (payload.old as { id?: string }).id
          if (!id) return
          setPlayerRows((cur) => cur.filter((p) => p.id !== id))
          setValueRows((cur) => {
            const next: Record<string, ValueRow> = {}
            for (const [k, v] of Object.entries(cur)) if (v.player_id !== id) next[k] = v
            return next
          })
          return
        }
        const row = payload.new as unknown as PlayerRow
        if (!idsRef.current.has(row.table_id)) return
        setPlayerRows((cur) =>
          cur.some((p) => p.id === row.id) ? cur.map((p) => (p.id === row.id ? { ...p, ...row } : p)) : [...cur, row],
        )
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_table_values' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          const old = payload.old as Partial<ValueRow>
          if (!old.player_id || !old.kind || !old.item_id) return
          const key = keyOf(old.player_id, old.kind, old.item_id)
          if (pending.current.has(key)) return
          setValueRows((cur) => {
            if (!(key in cur)) return cur
            const next = { ...cur }
            delete next[key]
            return next
          })
          return
        }
        const row = payload.new as unknown as ValueRow
        if (!idsRef.current.has(row.table_id)) return
        const key = keyOf(row.player_id, row.kind, row.item_id)
        if (pending.current.has(key)) return
        setValueRows((cur) => ({ ...cur, [key]: row }))
      })
      // 〔規則 185①〕電視跳過：Presence 名單同步給 scoreReveal（誰在看電視、誰按了跳過）
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as unknown as Record<string, Partial<TvPresence>[]>
        const list: TvPresence[] = []
        for (const metas of Object.values(state)) {
          for (const m of metas) {
            if (typeof m.table !== 'string') continue
            if (m.tv !== 'playing' && m.tv !== 'skip' && m.tv !== 'force') continue
            list.push({ table: m.table, player: typeof m.player === 'string' ? m.player : null, tv: m.tv })
          }
        }
        setPresenceAll(list)
      })
      .subscribe((status) => {
        // 連上（或斷線重連）時補讀一次，避免漏掉中間的變動
        if (status === 'SUBSCRIBED') {
          subscribed = true
          void load()
          trackNow()
        }
      })
    // 我的電視狀態變了就更新 Presence（沒在播就取消登記）
    function trackNow() {
      const m = getMyTv()
      if (m.table === null) {
        if (tracked) void channel.untrack()
        tracked = false
        return
      }
      tracked = true
      void channel.track({ table: m.table, player: m.player, tv: m.tv })
    }
    const offMine = subscribeMyTv(() => {
      if (subscribed) trackNow()
    })
    function handleVisible() {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      document.removeEventListener('visibilitychange', handleVisible)
      offMine()
      setPresenceAll([])
      void supabase.removeChannel(channel)
    }
  }, [gatheringId, load])

  const setValue = useCallback(
    (playerId: string, kind: ValueKind, item: string, value: number) => {
      const tableId = playerTable.current.get(playerId)
      if (!tableId) return
      const v = clampValue(value)
      const key = keyOf(playerId, kind, item)
      setValueRows((cur) => ({
        ...cur,
        [key]: { table_id: tableId, player_id: playerId, kind, item_id: item, value: v },
      }))
      const queued = pending.current.get(key)
      if (queued) {
        queued.value = v
        return
      }
      const entry: Pending = { value: v, table: tableId, player: playerId, kind, item }
      pending.current.set(key, entry)
      void (async () => {
        for (;;) {
          const sent = entry.value
          const res = await supabase.rpc('game_table_set_value', {
            p_player: playerId,
            p_kind: kind,
            p_item: item,
            p_value: sent,
          })
          if (res.error) {
            pending.current.delete(key)
            setError(explain(res.error.message))
            void load()
            return
          }
          if (entry.value === sent) {
            pending.current.delete(key)
            return
          }
        }
      })()
    },
    [load],
  )

  const createFromDraft = useCallback(
    async (d: Draft): Promise<{ id: string | null; message: string }> => {
      const c = await supabase.rpc('game_table_create', {
        p_gathering: gatheringId,
        p_title: d.title.trim(),
        p_bgg: d.bggName,
      })
      if (c.error || typeof c.data !== 'string') {
        return { id: null, message: explain(c.error?.message ?? '') }
      }
      const id = c.data
      let failed = ''
      for (const p of d.players) {
        const r = await supabase.rpc('game_table_add_player', {
          p_table: id,
          p_name: p.name.trim(),
          p_user: p.userId,
        })
        if (r.error) {
          failed = explain(r.error.message)
          break
        }
      }
      if (!failed) {
        const s = await supabase.rpc('game_table_save_setup', {
          p_table: id,
          p_phase: 'play',
          p_closed: false,
          p_tools: d.tools,
          p_disabled: [],
          p_res_rows: d.resRows,
          p_score_rows: d.scoreRows,
          p_hold_sets: [],
          p_official: d.official ?? [],
        })
        if (s.error) failed = explain(s.error.message)
      }
      // 規則 208：有登記開桌流程的款式，建好後把 start_done 設成 false（資料庫預設 true＝舊桌子不進流程）。
      // 設不成功不算建桌失敗：這桌只是跳過流程、資源照舊顯示
      // 規則 210：沒有官方資源計數器的款式（例如旭日，只問擴充、模組與氏族）建桌後一律進流程
      const flowGame = hasStartFlow(d.bggName) && (!officialKinds(d.bggName).includes('resource') || (!!d.official?.includes('resource') && d.tools.includes('resource')))
      if (!failed && flowGame) {
        await supabase.rpc('game_table_set_start_done', { p_table: id, p_done: false })
      }
      if (failed) {
        // 中途失敗：把這桌整個刪掉，不留下半成品
        await supabase.rpc('game_table_delete', { p_table: id })
        return { id: null, message: failed }
      }
      await load()
      return { id, message: '' }
    },
    [gatheringId, load],
  )

  const saveSetup = useCallback(
    async (t: GameTableData, patch: SetupPatch): Promise<boolean> => {
      const next = {
        closed: patch.closed ?? t.closed,
        tools: patch.tools ?? t.tools,
        disabled: patch.disabled ?? t.disabled,
        resRows: patch.resRows ?? t.resRows,
        scoreRows: patch.scoreRows ?? t.scoreRows,
        holdSets: patch.holdSets ?? t.holdSets,
        official: patch.official ?? t.official,
      }
      setTableRows((cur) =>
        cur.map((r) =>
          r.id === t.id
            ? {
                ...r,
                closed: next.closed,
                tools: next.tools,
                disabled: next.disabled,
                res_rows: next.resRows,
                score_rows: next.scoreRows,
                hold_sets: next.holdSets,
                official: next.official,
              }
            : r,
        ),
      )
      const r = await supabase.rpc('game_table_save_setup', {
        p_table: t.id,
        p_phase: 'play',
        p_closed: next.closed,
        p_tools: next.tools,
        p_disabled: next.disabled,
        p_res_rows: next.resRows,
        p_score_rows: next.scoreRows,
        p_hold_sets: next.holdSets,
        p_official: next.official,
      })
      if (r.error) {
        setError(explain(r.error.message))
        void load()
        return false
      }
      return true
    },
    [load],
  )

  const addPlayer = useCallback(
    async (tableId: string, name: string, userId: string | null): Promise<boolean> => {
      const r = await supabase.rpc('game_table_add_player', {
        p_table: tableId,
        p_name: name.trim(),
        p_user: userId,
      })
      if (r.error) {
        setError(explain(r.error.message))
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const updatePlayer = useCallback(
    async (p: TablePlayer, patch: { name?: string; userId?: string | null }): Promise<boolean> => {
      const r = await supabase.rpc('game_table_update_player', {
        p_player: p.id,
        p_name: (patch.name ?? p.name).trim(),
        p_user: patch.userId === undefined ? p.userId : patch.userId,
        p_sort: p.sort,
      })
      if (r.error) {
        setError(explain(r.error.message))
        await load()
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const renameSelf = useCallback(
    async (playerId: string, name: string): Promise<boolean> => {
      const r = await supabase.rpc('game_table_rename_self', { p_player: playerId, p_name: name.trim() })
      if (r.error) {
        setError(explain(r.error.message))
        await load()
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const setRole = useCallback(
    async (playerId: string, roleKey: string | null): Promise<boolean> => {
      const r = await supabase.rpc('game_table_set_role', { p_player: playerId, p_role: roleKey })
      if (r.error) {
        setError(explain(r.error.message))
        await load()
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const removePlayer = useCallback(
    async (playerId: string): Promise<boolean> => {
      const r = await supabase.rpc('game_table_remove_player', { p_player: playerId })
      if (r.error) {
        setError(explain(r.error.message))
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const deleteTable = useCallback(
    async (tableId: string): Promise<boolean> => {
      const r = await supabase.rpc('game_table_delete', { p_table: tableId })
      if (r.error) {
        setError(explain(r.error.message))
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const callRound = useCallback(
    async (fn: string, args: Record<string, unknown>): Promise<boolean> => {
      const r = await supabase.rpc(fn, args)
      if (r.error) {
        setError(explain(r.error.message))
        return false
      }
      await load()
      return true
    },
    [load],
  )

  const roundSetup = useCallback(
    (tableId: string, order: string[], current: number, rounds: number | null) =>
      callRound('game_table_round_setup', { p_table: tableId, p_order: order, p_current: current, p_rounds: rounds }),
    [callRound],
  )
  const endTurn = useCallback((tableId: string) => callRound('game_table_end_turn', { p_table: tableId }), [callRound])
  const roundAgain = useCallback(
    (tableId: string, rounds: number) => callRound('game_table_round_again', { p_table: tableId, p_rounds: rounds }),
    [callRound],
  )
  const roundClear = useCallback((tableId: string) => callRound('game_table_round_clear', { p_table: tableId }), [callRound])
  const seatOpen = useCallback(
    (tableId: string, start: string | null) => callRound('game_table_set_start', { p_table: tableId, p_start: start }),
    [callRound],
  )
  const pickSeat = useCallback(
    (tableId: string, playerId: string, n: number | null) =>
      callRound('game_table_pick_seat', { p_table: tableId, p_player: playerId, p_n: n }),
    [callRound],
  )
  const seatDone = useCallback((tableId: string) => callRound('game_table_seat_done', { p_table: tableId }), [callRound])
  const setExpansions = useCallback(
    (tableId: string, list: string[]) => callRound('game_table_set_expansions', { p_table: tableId, p_expansions: list }),
    [callRound],
  )
  const setStartDone = useCallback(
    (tableId: string, done: boolean) => callRound('game_table_set_start_done', { p_table: tableId, p_done: done }),
    [callRound],
  )
  const saveFinal = useCallback(async (t: GameTableData): Promise<boolean> => {
    if (t.players.length === 0) return false
    // 各項分數快照（規則 144）：每個計分項目一筆，n 名稱、i 圖示、v 填的值、g 加分 1／扣分 -1；最多 60 項
    const scores = t.players.map((p) => ({
      k: p.id,
      uid: p.userId,
      name: p.name,
      s: totalOf(t, p.id),
      items: t.scoreRows.slice(0, 60).map((r) => ({ n: r.name, i: r.icon, v: cellValue(t, r, p.id), g: r.sign < 0 ? -1 : 1 })),
    }))
    const r = await supabase.rpc('game_table_save_final', { p_table: t.id, p_bgg: t.bggName || t.title, p_scores: scores })
    if (r.error) {
      setError('終局分數沒有存成功：' + explain(r.error.message))
      return false
    }
    return true
  }, [])

  // 取消結束／結束時選「不存分數」：刪掉這桌已存的終局分數
  const clearFinal = useCallback(async (tableId: string): Promise<boolean> => {
    const r = await supabase.rpc('game_table_clear_final', { p_table: tableId })
    if (r.error) {
      setError('分數沒有清掉：' + explain(r.error.message))
      return false
    }
    return true
  }, [])

  const tables = useMemo(() => buildTables(tableRows, playerRows, valueRows), [tableRows, playerRows, valueRows])
  const clearError = useCallback(() => setError(''), [])

  return {
    tables,
    loaded,
    error,
    clearError,
    setValue,
    createFromDraft,
    saveSetup,
    addPlayer,
    updatePlayer,
    renameSelf,
    setRole,
    removePlayer,
    deleteTable,
    roundSetup,
    endTurn,
    roundAgain,
    roundClear,
    seatOpen,
    pickSeat,
    seatDone,
    setExpansions,
    setStartDone,
    saveFinal,
    clearFinal,
  }
}
