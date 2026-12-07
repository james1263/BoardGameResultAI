import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import { cellValue, currentTurnPlayer, linkedResource, roundOn, seatOrderIds, toolActive, totalOf, type GameTableData } from '../lib/gameTable'
import { supabase } from '../lib/supabase'
import '../styles/round-counter.css'
import { rowPoints } from '../lib/scoreSheet'
import type { RoomTablesApi } from '../lib/gameTableSync'
import { calc, fmt, type TimerRow } from './RoomTimer'
import ScoreRace, { type RaceLane } from './ScoreRace'

// 回合計數器與終局記分板（Let's start 6-3＋6-4）。
// 回合計數器是一個小工具（TableTool 'round'）：管理者設定玩家順序、現在輪到誰、要不要倒數 N 回合（N 含正在進行的這一回合）。
//   每位玩家結束自己的回合按箭頭（有計時器時改按計時器的「結束回合」），下一位手機跳出「輪到你了」；
//   最後一位結束＝過一回合，倒數歸 0 時資料庫記下 final_at，每支手機（Realtime）自動跳出終局記分板。
// FinalBoard：第一列是自己，其後依目前總分由高到低；有人改分數就即時重排。

const MAX_ROUNDS = 99
const LINE_COLORS = ['#e4572e', '#17a398', '#f3a712', '#6a4c93', '#2e86ab', '#8ac926', '#ff6b9d', '#6c757d', '#b5651d', '#00b4d8', '#9b2226', '#588157']

// 走勢圖：橫軸是計分項目的順序（第 1 項、第 2 項…），縱軸是到這一項為止的累計分數；每位玩家一條線，自己較粗
function ScoreChart({ table, meId }: { table: GameTableData; meId: string | undefined }) {
  const rows = table.scoreRows
  const k = rows.length
  if (k === 0 || table.players.length === 0) return null
  const series = table.players.map((p, idx) => {
    let sum = 0
    const pts = [0]
    for (const row of rows) {
      sum += rowPoints(row, cellValue(table, row, p.id))
      pts.push(sum)
    }
    return { id: p.id, name: p.name, color: LINE_COLORS[idx % LINE_COLORS.length], pts }
  })
  const all = series.flatMap((s) => s.pts)
  const lo = Math.min(0, ...all)
  const hi = Math.max(1, ...all)
  const W = 300
  const H = 130
  const L = 30
  const R = 10
  const T = 10
  const B = 18
  const x = (i: number) => L + (i * (W - L - R)) / k
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1)
  return (
    <div className="gfb-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="各計分項目累計分數走勢">
        <line x1={L} y1={y(lo)} x2={W - R} y2={y(lo)} className="gfb-axis" />
        <line x1={L} y1={T} x2={L} y2={y(lo)} className="gfb-axis" />
        <text x={L - 4} y={y(hi) + 4} textAnchor="end" className="gfb-tick">
          {hi}
        </text>
        <text x={L - 4} y={y(lo) + 4} textAnchor="end" className="gfb-tick">
          {lo}
        </text>
        {Array.from({ length: k }, (_, i) => (
          <text key={i} x={x(i + 1)} y={H - 4} textAnchor="middle" className="gfb-tick">
            {i + 1}
          </text>
        ))}
        {series.map((s) => (
          <g key={s.id}>
            <polyline
              points={s.pts.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={s.id === meId ? 3.2 : 1.8}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={x(k)} cy={y(s.pts[k])} r={s.id === meId ? 4 : 3} fill={s.color} />
          </g>
        ))}
      </svg>
      <ul className="gfb-legend">
        {series.map((s) => (
          <li key={s.id}>
            <span className="gfb-dot" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      <p className="gfb-hint">橫軸是第幾個計分項目，縱軸是累計分數，隨大家填分即時更新。</p>
    </div>
  )
}

// 6-3：全螢幕底部導覽列的倒數計時鈕。顯示現在輪到的人的剩餘時間，按下去＝結束回合並換下一位（room_timer_act next）。
// 輪到的人或管理者才按得下去；暫停中顯示「暫停中」、不能按（暫停只凍結時間，不換人）。時間歸零不會自動換人。
// 自己讀 room_timers 並訂閱 Realtime（頻道名與 RoomTimer 的不同，避免互相蓋掉）；回合計數器開著時由 onTurnEnd 一起換人。
export function TimerEndButton({
  gatheringId,
  isAdmin,
  myId,
  disabled,
  onTurnEnd,
}: {
  gatheringId: string
  isAdmin: boolean
  myId: string | null
  disabled?: boolean
  onTurnEnd?: () => void
}) {
  const [timer, setTimer] = useState<TimerRow | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    const load = () => {
      void supabase
        .from('room_timers')
        .select('*')
        .eq('gathering_id', gatheringId)
        .maybeSingle()
        .then((r) => {
          if (alive && !r.error) setTimer((r.data as TimerRow | null) ?? null)
        })
    }
    load()
    const channel = supabase
      .channel(`room-timer-btn-${gatheringId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_timers', filter: `gathering_id=eq.${gatheringId}` }, (payload) => {
        if (payload.eventType === 'DELETE') setTimer(null)
        else setTimer(payload.new as unknown as TimerRow)
      })
      .subscribe()
    const visible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', visible)
      void supabase.removeChannel(channel)
    }
  }, [gatheringId])

  const running = timer?.running ?? false
  const startedAt = timer?.turn_started_at ?? null
  useEffect(() => {
    if (!running) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [running, startedAt])

  const curId = timer ? (timer.order_user_ids[timer.current_index] ?? null) : null
  if (!timer || !curId) return null
  const mine = !!myId && curId === myId
  const v = calc(timer, curId, true, now)
  const can = !disabled && !busy && running && (isAdmin || mine)
  const warn = running && !v.over && v.left <= 10

  async function end() {
    if (!can) return
    setBusy(true)
    const res = await supabase.rpc('room_timer_act', { p_gathering: gatheringId, p_action: 'next' })
    setBusy(false)
    if (res.error) return
    if (res.data) setTimer(res.data as TimerRow)
    onTurnEnd?.()
  }

  return (
    <button
      type="button"
      className={`gtb-btn rc-tbtn${v.over && running ? ' over' : warn ? ' warn' : ''}${can && mine ? ' go' : ''}`}
      aria-label="結束回合並換下一位"
      disabled={!can}
      onClick={() => void end()}
    >
      <b>{running ? (v.over ? '0:00' : fmt(v.left)) : '暫停中'}</b>
      <small>{can ? '結束回合' : '倒數'}</small>
    </button>
  )
}

export const ROUND_SETUP_EVENT = 'boardgame-round-setup'

const openRoundSetup = (tableId: string) => window.dispatchEvent(new CustomEvent(ROUND_SETUP_EVENT, { detail: { tableId } }))

// 全螢幕底部導覽列最右邊：回合計數器的狀態與箭頭（每位玩家都有箭頭，輪到自己或管理者才按得下去）。
// 有計時器時箭頭隱藏——結束回合改按旁邊的倒數計時鈕（TimerEndButton）或計時器卡片的「結束回合」，兩者都會同時通知回合計數器。
export function RoundButtons({
  table,
  api,
  isAdmin,
  myId,
  onOpenBoard,
}: {
  table: GameTableData
  api: RoomTablesApi
  isAdmin: boolean
  myId: string | null
  onOpenBoard: () => void
}) {
  const [busy, setBusy] = useState(false)
  if (!toolActive(table, 'round')) return null
  const final = table.finalAt != null
  if (final) {
    return (
      <button type="button" className="gtb-btn gtb-arrow" onClick={onOpenBoard}>
        記分板
      </button>
    )
  }
  if (!roundOn(table)) {
    return isAdmin && !table.closed ? (
      <button type="button" className="gtb-btn gtb-arrow" aria-label="設定回合計數器" onClick={() => openRoundSetup(table.id)}>
        回合
      </button>
    ) : null
  }
  const cur = currentTurnPlayer(table)
  const mine = !!cur && cur.userId !== null && cur.userId === myId
  const can = !table.closed && !busy && (isAdmin || mine)
  const left = table.roundsLeft ?? null
  const chipInner = (
    <>
      <b>{cur ? cur.name : '—'}</b>
      <small>{left !== null ? `剩 ${left} 回合` : `第 ${table.roundNo ?? 1} 回合`}</small>
    </>
  )
  return (
    <>
      {isAdmin ? (
        <button type="button" className={`rc-chip${mine ? ' mine' : ''}`} aria-label="修改回合計數器" onClick={() => openRoundSetup(table.id)}>
          {chipInner}
        </button>
      ) : (
        <span className={`rc-chip${mine ? ' mine' : ''}`}>{chipInner}</span>
      )}
      {!toolActive(table, 'timer') && (
        <button
          type="button"
          className={`gtb-btn gtb-arrow${mine ? ' rc-go' : ''}`}
          aria-label="我的回合結束"
          disabled={!can}
          onClick={async () => {
            setBusy(true)
            await api.endTurn(table.id)
            setBusy(false)
          }}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </button>
      )}
    </>
  )
}

type OrderItem = { id: string; name: string; on: boolean }

function RoundSetup({
  table,
  api,
  gatheringId,
  onClose,
}: {
  table: GameTableData
  api: RoomTablesApi
  gatheringId: string
  onClose: () => void
}) {
  const timerOn = toolActive(table, 'timer')
  const already = roundOn(table)
  const bound = table.players.filter((p) => p.userId)
  const unbound = table.players.length - bound.length
  const [items, setItems] = useState<OrderItem[]>([])
  const [ready, setReady] = useState(false)
  const [curId, setCurId] = useState('')
  const [count, setCount] = useState(table.roundsLeft != null)
  const [n, setN] = useState(String(table.roundsLeft ?? 3))
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState(false)
  const [endArmed, setEndArmed] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let dead = false
    void (async () => {
      let ids: string[] = []
      let fromTimer = false
      let fromSeat = false
      const seatIds = seatOrderIds(table).filter((id) => bound.some((p) => p.id === id))
      if (already) {
        ids = (table.turnOrder ?? []).filter((id) => bound.some((p) => p.id === id))
      } else if (seatIds.length > 0) {
        ids = seatIds
        fromSeat = true
      } else if (timerOn) {
        const r = await supabase.from('room_timers').select('order_user_ids').eq('gathering_id', gatheringId).maybeSingle()
        const uids = ((r.data as { order_user_ids?: string[] | null } | null)?.order_user_ids ?? []) as string[]
        ids = uids.map((u) => bound.find((p) => p.userId === u)?.id).filter((x): x is string => !!x)
        fromTimer = ids.length > 0
      }
      if (ids.length === 0) ids = bound.map((p) => p.id)
      const list: OrderItem[] = [
        ...ids.map((id) => ({ id, name: table.players.find((p) => p.id === id)?.name ?? '', on: true })),
        ...bound.filter((p) => !ids.includes(p.id)).map((p) => ({ id: p.id, name: p.name, on: false })),
      ]
      if (dead) return
      setItems(list)
      setCurId(already ? (currentTurnPlayer(table)?.id ?? ids[0] ?? '') : (ids[0] ?? ''))
      if (fromSeat) setNote('已照選好的順位排好，第 1 位現在輪到。')
      else if (fromTimer) setNote('已照計時器的順序排好。')
      setReady(true)
    })()
    return () => {
      dead = true
    }
    // 只在打開時排一次，之後玩家自己調
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onItems = items.filter((i) => i.on)
  const rounds = Math.round(Number(n))
  const roundsOk = !count || (n.trim() !== '' && Number.isFinite(rounds) && rounds >= 0 && rounds <= MAX_ROUNDS)
  const canSave = ready && !busy && onItems.length >= 2 && roundsOk

  function move(index: number, dir: -1 | 1) {
    const to = index + dir
    if (to < 0 || to >= items.length) return
    const next = items.slice()
    const tmp = next[index]
    next[index] = next[to]
    next[to] = tmp
    setItems(next)
  }

  function toggle(index: number) {
    const next = items.map((it, i) => (i === index ? { ...it, on: !it.on } : it))
    setItems(next)
    const target = next[index]
    if (!target.on && target.id === curId) setCurId(next.find((x) => x.on)?.id ?? '')
    if (target.on && !curId) setCurId(target.id)
  }

  async function save() {
    if (!canSave) return
    const order = onItems.map((i) => i.id)
    const idx = Math.max(0, order.indexOf(curId))
    setBusy(true)
    const ok = await api.roundSetup(table.id, order, idx, count ? rounds : null)
    setBusy(false)
    if (ok) onClose()
  }

  async function endGame() {
    if (!endArmed) {
      setEndArmed(true)
      return
    }
    setBusy(true)
    const order = table.turnOrder ?? []
    const idx = Math.max(0, order.indexOf(currentTurnPlayer(table)?.id ?? ''))
    const ok = await api.roundSetup(table.id, order, idx, 0)
    setBusy(false)
    if (ok) onClose()
  }

  async function clear() {
    if (!armed) {
      setArmed(true)
      return
    }
    setBusy(true)
    const ok = await api.roundClear(table.id)
    setBusy(false)
    if (ok) onClose()
  }

  return createPortal(
    <div className="gfb-backdrop" onClick={onClose}>
      <div className="gfb-sheet rc-sheet" role="dialog" aria-label="回合計數器" onClick={(event) => event.stopPropagation()}>
        <div className="gfb-head">
          <b>回合計數器</b>
          <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {!ready ? (
          <p className="gfb-hint">讀取中…</p>
        ) : (
          <>
            <p className="gfb-hint">
              玩家順序（打勾的才輪流）。每位玩家結束自己的回合就按箭頭，下一位的手機會跳出「輪到你了」。
              {timerOn ? ' 這桌有計時器：順序要和計時器一樣，結束回合請按計時器的「結束回合」，箭頭會隱藏。' : ''}
            </p>
            {note && <p className="gfb-hint">{note}</p>}
            {unbound > 0 && <p className="gfb-hint">有 {unbound} 位玩家沒綁帳號，不能放進順序。</p>}
            <ul className="rc-list">
              {items.map((it, i) => (
                <li key={it.id} className={it.on ? 'on' : ''}>
                  <label className="rc-check">
                    <input type="checkbox" checked={it.on} onChange={() => toggle(i)} />
                    <span>{it.name}</span>
                  </label>
                  {it.on && (
                    <label className="rc-cur">
                      <input type="radio" name="rc-cur" checked={curId === it.id} onChange={() => setCurId(it.id)} />
                      <span>現在輪到</span>
                    </label>
                  )}
                  <button type="button" className="rc-mv" aria-label="上移" disabled={i === 0} onClick={() => move(i, -1)}>
                    ↑
                  </button>
                  <button type="button" className="rc-mv" aria-label="下移" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    ↓
                  </button>
                </li>
              ))}
            </ul>
            {onItems.length < 2 && <p className="gfb-hint rc-warn">至少要 2 位玩家。</p>}
            <label className="rc-count">
              <input type="checkbox" checked={count} onChange={(event) => setCount(event.target.checked)} />
              <span>倒數回合</span>
              <input
                className="gfb-input rc-n"
                type="number"
                inputMode="numeric"
                min={0}
                max={MAX_ROUNDS}
                value={n}
                disabled={!count}
                aria-label="回合數"
                onChange={(event) => setN(event.target.value)}
              />
            </label>
            <p className="gfb-hint">
              倒數的回合數包含正在進行的這一回合：中途才設定也行，「現在輪到」選到誰，就從他開始，輪完剩下的人就算過一回合。到 0 時每個人的手機會跳出終局記分板；填 0＝現在就終局。不勾＝只提醒換人、不倒數。
            </p>
            <div className="gfb-btns">
              {already && (
                <button type="button" className="gfb-btn" disabled={busy} onClick={() => void endGame()}>
                  {endArmed ? '再按一次結束' : '結束遊戲'}
                </button>
              )}
              {already && (
                <button type="button" className="gfb-btn" disabled={busy} onClick={() => void clear()}>
                  {armed ? '再按一次關閉' : '關閉計數器'}
                </button>
              )}
              <button type="button" className="gfb-btn main" disabled={!canSave} onClick={() => void save()}>
                {already ? '更新' : '開始'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

// 常駐在全螢幕外層（不依賴底部導覽列有沒有顯示）：管理者的設定視窗、忘了設定時自動跳出一次、「輪到你了」提示
export function RoundHost({
  table,
  api,
  gatheringId,
  isAdmin,
  myId,
}: {
  table: GameTableData
  api: RoomTablesApi
  gatheringId: string
  isAdmin: boolean
  myId: string | null
}) {
  const tool = toolActive(table, 'round')
  const set = roundOn(table)
  const final = table.finalAt != null
  const [open, setOpen] = useState(false)
  const [show, setShow] = useState(false)
  const prompted = useRef(new Set<string>())
  const savedSig = useRef<string>('')
  const prevSeq = useRef<number | null>(null)
  const hideTimer = useRef<number | null>(null)
  useBackClose(() => setOpen(false), open)

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ tableId?: string }>).detail
      if (detail?.tableId === table.id) setOpen(true)
    }
    window.addEventListener(ROUND_SETUP_EVENT, handler)
    return () => window.removeEventListener(ROUND_SETUP_EVENT, handler)
  }, [table.id])

  // 勾了回合計數器卻還沒設定：管理者進全螢幕時自動跳出設定，每桌只跳一次
  useEffect(() => {
    // 順位是選填：沒設順位也直接跳出回合設定，預設照玩家順序排好，可在視窗裡調
    if (!isAdmin || !tool || set || final || table.closed) return
    if (prompted.current.has(table.id)) return
    prompted.current.add(table.id)
    setOpen(true)
  }, [isAdmin, tool, set, final, table.closed, table.id])

  // 終局分數自動存：只有管理者的手機送出；終局記分板出現（finalAt）或「結束這桌」（closed）之後，
  // 分數有變就重存（debounce 1.5 秒），所以事後有人補填、結束這桌時都會再存一次。只有勾了計分表的桌才存。
  const hasScoreTool = toolActive(table, 'score') && table.scoreRows.length > 0
  const sig = table.players.map((p) => `${p.id}:${p.userId ?? ''}:${p.name}:${hasScoreTool ? totalOf(table, p.id) : 0}`).join('|')
  useEffect(() => {
    if (!isAdmin || !hasScoreTool || table.players.length === 0) return
    if (!final && !table.closed) return
    const key = `${table.id}#${sig}`
    if (savedSig.current === key) return
    const timer = window.setTimeout(() => {
      void api.saveFinal(table).then((ok) => {
        if (ok) savedSig.current = key
      })
    }, 1500)
    return () => window.clearTimeout(timer)
    // table 物件每次 Realtime 都會換，用 sig 判斷分數有沒有真的變
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, hasScoreTool, final, table.closed, table.id, sig])

  // 「輪到你了」：每換一次人 turnSeq 就 +1；剛進畫面不提示，只有「這次換到我」才提示約 2.5 秒
  const seq = table.turnSeq ?? 0
  const cur = currentTurnPlayer(table)
  const mineNow = !!cur && !!myId && cur.userId === myId
  useEffect(() => {
    prevSeq.current = null
  }, [table.id])
  useEffect(() => {
    if (prevSeq.current === null) {
      prevSeq.current = seq
      return
    }
    if (prevSeq.current === seq) return
    prevSeq.current = seq
    if (!tool || !set || final || table.closed || !mineNow) return
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate([200, 100, 200])
    setShow(true)
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setShow(false), 2500)
  }, [seq, tool, set, final, table.closed, mineNow])
  useEffect(
    () => () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    },
    [],
  )

  return (
    <>
      {open && tool && isAdmin && <RoundSetup table={table} api={api} gatheringId={gatheringId} onClose={() => setOpen(false)} />}
      {show &&
        createPortal(
          <div className="rc-toast" role="status" aria-live="assertive">
            輪到你了！
          </div>,
          document.body,
        )}
    </>
  )
}

export function FinalBoard({
  table,
  myId,
  isAdmin,
  open,
  onClose,
  onAgain,
}: {
  table: GameTableData
  myId: string | null
  isAdmin: boolean
  open: boolean
  onClose: () => void
  onAgain: (rounds: number) => void
}) {
  const [again, setAgain] = useState('1')
  useBackClose(onClose, open)
  if (!open) return null

  const hasScore = toolActive(table, 'score') && table.scoreRows.length > 0
  const totals = new Map(table.players.map((p) => [p.id, hasScore ? totalOf(table, p.id) : 0]))
  const rankOf = (pid: string) => 1 + table.players.filter((p) => (totals.get(p.id) ?? 0) > (totals.get(pid) ?? 0)).length
  const me = myId ? table.players.find((p) => p.userId === myId) : undefined
  const others = table.players
    .filter((p) => p.id !== me?.id)
    .sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || a.sort - b.sort)
  const ordered = me ? [me, ...others] : others
  // 賽馬：每位還在桌上的玩家目前淨分、已填格數（有紀錄＝填過，含 0；取自資源的列算已填）、還沒填的扣分列
  const raceLanes: RaceLane[] = hasScore
    ? ordered.filter((p) => !p.left).map((p) => {
        let filled = 0
        let pendingPen = 0
        for (const row of table.scoreRows) {
          const has = !!linkedResource(table, row) || table.scores[p.id]?.[row.id] !== undefined
          if (has) filled += 1
          else if (row.sign === -1) pendingPen += 1
        }
        return { p: p.id, name: p.name, net: totals.get(p.id) ?? 0, filled, total: table.scoreRows.length, pendingPen }
      })
    : []
  const n = Math.round(Number(again))
  const hasTie = hasScore && new Set(totals.values()).size < totals.size
  const againOk = again.trim() !== '' && Number.isFinite(n) && n >= 1 && n <= MAX_ROUNDS

  return createPortal(
    <div className="gfb-backdrop" onClick={onClose}>
      <div className="gfb-sheet" role="dialog" aria-label="終局記分板" onClick={(event) => event.stopPropagation()}>
        <div className="gfb-head">
          <b>終局記分板</b>
          <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {hasScore ? (
          <ol className="gfb-list">
            {ordered.map((p) => (
              <li key={p.id} className={`gfb-row${p.id === me?.id ? ' me' : ''}${p.left ? ' left' : ''}`}>
                <span className="gfb-rank">{rankOf(p.id)}</span>
                <span className="gfb-name">
                  {p.name}
                  {p.id === me?.id ? '（你）' : ''}
                </span>
                <span className="gfb-total">{totals.get(p.id)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="gfb-hint">遊戲結束！這桌沒有計分表，所以沒有記分板。</p>
        )}
        {hasScore && hasTie && <p className="gfb-hint">有同分的玩家，名次相同；同分怎麼判定，請參閱規則書。</p>}
        {hasScore && <ScoreRace lanes={raceLanes} selP={me?.id ?? null} />}
        {hasScore && <ScoreChart table={table} meId={me?.id} />}
        {isAdmin && !table.closed && (
          <div className="gfb-again">
            <input
              className="gfb-input"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_ROUNDS}
              value={again}
              aria-label="再來幾回合"
              onChange={(event) => setAgain(event.target.value)}
            />
            <button
              type="button"
              className="gfb-btn"
              disabled={!againOk}
              onClick={() => {
                onAgain(n)
                onClose()
              }}
            >
              再來 {againOk ? n : ''} 回合
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
