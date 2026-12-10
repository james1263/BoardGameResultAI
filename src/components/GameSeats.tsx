import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackClose } from '../lib/useBackClose'
import { seatNeeded, toolActive, type GameTableData, type TablePlayer } from '../lib/gameTable'
import { supabase } from '../lib/supabase'
import type { RoomTablesApi } from '../lib/gameTableSync'
import { seatStartValue } from '../data/component/officialTools'
import LadderTool from './LadderTool'
import '../styles/game-seats.css'

// 6-2 起始玩家與順位。
// 只有這桌勾了「回合計數器」或「計時器」才需要：管理者先（選填）用爬梯子抽起始玩家（順位固定 1），
// 再讓每位玩家在自己的手機選順位數字（不可重複），全部選好後管理者按「確定」。
// 確定後：回合計數器的設定視窗會帶著這份順序（見 GameFinal.tsx）；有計時器就用同一份順序重設計時器。
// 沒勾這兩個工具的桌不會有這個流程（爬梯子只決定誰先，在小工具裡用）。

export const SEAT_EVENT = 'boardgame-seat-open'
const openSeatSheet = (tableId: string) => window.dispatchEvent(new CustomEvent(SEAT_EVENT, { detail: { tableId } }))

type Props = {
  table: GameTableData
  api: RoomTablesApi
  gatheringId: string
  isAdmin: boolean
  myId: string | null
}

const isMine = (table: GameTableData, myId: string | null) => !!myId && table.players.some((p) => p.userId === myId)

// 底部導覽列的「順位」按鈕：管理者隨時可開（重抽、重選）；一般玩家只有在管理者開始選順位、而自己還沒關掉時才用得到
export function SeatButton({ table, isAdmin, myId }: Omit<Props, 'api' | 'gatheringId'>) {
  if (!seatNeeded(table)) return null
  const info = table.seatInfo ?? null
  const canPick = !!info?.open && !info.done && isMine(table, myId)
  if (!isAdmin && !canPick) return null
  return (
    <button type="button" className="gtb-btn gtb-arrow" aria-label="順位" onClick={() => openSeatSheet(table.id)}>
      順位
    </button>
  )
}

export function SeatHost({ table, api, gatheringId, isAdmin, myId }: Props) {
  const need = seatNeeded(table)
  const info = table.seatInfo ?? null
  const mine = isMine(table, myId)
  const [open, setOpen] = useState(false)
  const shownKey = useRef('')
  useBackClose(() => setOpen(false), open)

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ tableId?: string }>).detail
      if (detail?.tableId === table.id) setOpen(true)
    }
    window.addEventListener(SEAT_EVENT, handler)
    return () => window.removeEventListener(SEAT_EVENT, handler)
  }, [table.id])

  // 順位是選填（規則 66）：管理者不再自動跳出；沒設順位時照玩家順序輪，要設從底部「順位」或設定畫面的「調整順位」進來

  // 玩家：管理者開始選順位時自動跳出（同一次開始只跳一次）
  const key = info?.open && !info.done ? `${table.id}|${info.start ?? ''}` : ''
  useEffect(() => {
    if (!key || !need || !mine || isAdmin) return
    if (shownKey.current === key) return
    shownKey.current = key
    setOpen(true)
  }, [key, need, mine, isAdmin])

  if (!open || !need) return null
  return <SeatSheet table={table} api={api} gatheringId={gatheringId} isAdmin={isAdmin} myId={myId} onClose={() => setOpen(false)} />
}

function SeatSheet({ table, api, gatheringId, isAdmin, myId, onClose }: Props & { onClose: () => void }) {
  const bound = useMemo(() => table.players.filter((p) => p.userId), [table.players])
  const unbound = table.players.length - bound.length
  const info = table.seatInfo ?? null
  const picks = info?.picks ?? {}
  const total = bound.length
  const me = bound.find((p) => p.userId === myId) ?? null
  const [target, setTarget] = useState(me?.id ?? '')
  const [restart, setRestart] = useState(false)
  const [ladder, setLadder] = useState(false)
  const [first, setFirst] = useState<number | null>(null)
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const showStart = isAdmin && (!info?.open || restart)
  const finished = !!info?.done && !restart
  const sorted = useMemo(
    () => bound.slice().sort((a, b) => (picks[a.id] ?? 99) - (picks[b.id] ?? 99) || a.name.localeCompare(b.name)),
    [bound, picks],
  )
  const allPicked = total >= 2 && bound.every((p) => picks[p.id] != null)
  const timerOn = toolActive(table, 'timer')
  const roundOn = toolActive(table, 'round')

  async function begin(start: string | null) {
    setBusy(true)
    const ok = await api.seatOpen(table.id, start)
    setBusy(false)
    if (ok) {
      setRestart(false)
      setLadder(false)
      setFirst(null)
      setNote('')
      setTarget(me?.id ?? '')
    }
  }

  async function pick(n: number) {
    if (!target) return
    setBusy(true)
    await api.pickSeat(table.id, target, picks[target] === n ? null : n)
    setBusy(false)
  }

  // 計時器的順序是帳號順序：用同一份順位重設（沒建立過計時器就不動，之後建立時預設用這份順序）
  async function syncTimer(order: TablePlayer[]) {
    const uids = order.map((p) => p.userId).filter((x): x is string => !!x)
    const r = await supabase
      .from('room_timers')
      .select('mode,turn_seconds,pool_seconds,byoyomi_seconds,byoyomi_periods')
      .eq('gathering_id', gatheringId)
      .maybeSingle()
    const d = r.data as {
      mode: string
      turn_seconds: number
      pool_seconds: number
      byoyomi_seconds: number
      byoyomi_periods: number
    } | null
    if (r.error || !d) return true
    const res = await supabase.rpc('admin_room_timer_setup', {
      p_gathering: gatheringId,
      p_mode: d.mode,
      p_turn: d.turn_seconds,
      p_pool: d.pool_seconds,
      p_byo: d.byoyomi_seconds,
      p_periods: d.byoyomi_periods,
      p_order: uids,
    })
    return !res.error
  }

  // 規則 206：有官方資源計數器、起始資源依順位不同的桌（羅倫佐的起始錢），順位確定後自動套用到每位玩家。
  // 數字被手動改過（不是沒動過、也不是任何順位的標準值）就不覆蓋。
  function applySeatStart() {
    if (!table.official.includes('resource')) return
    for (const p of bound) {
      const n = picks[p.id]
      if (n == null) continue
      for (const row of table.resRows) {
        const v = seatStartValue(table.bggName, row.id, n, table.res[p.id]?.[row.id])
        if (v !== null) api.setValue(p.id, 'res', row.id, v)
      }
    }
  }

  async function confirm() {
    if (!allPicked || busy) return
    setBusy(true)
    const ok = await api.seatDone(table.id)
    if (ok) applySeatStart()
    let timerOk = true
    if (ok && timerOn) timerOk = await syncTimer(sorted)
    setBusy(false)
    if (!ok) return
    if (!timerOk) {
      setNote('順位已確定，但計時器的順序沒同步成功，請在計時器按「設定」自己調。')
      return
    }
    onClose()
  }

  function askRestart() {
    if (!armed) {
      setArmed(true)
      return
    }
    setArmed(false)
    setRestart(true)
  }

  const startId = info?.start ?? null
  const targetIsStart = !!startId && target === startId
  const takenBy = (n: number) => Object.entries(picks).some(([k, v]) => v === n && k !== target)

  return createPortal(
    <div className="gfb-backdrop" onClick={onClose}>
      <div className="gfb-sheet gs-sheet" role="dialog" aria-label="順位" onClick={(event) => event.stopPropagation()}>
        <div className="gfb-head">
          <b>起始玩家與順位</b>
          <button type="button" className="ui-iconbtn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {!isAdmin && !info?.open && <p className="gfb-hint">等管理者開始選順位。</p>}

        {showStart && (
          <>
            {!ladder ? (
              <>
                <p className="gfb-hint">
                  {roundOn ? '回合計數器' : ''}
                  {roundOn && timerOn ? '與' : ''}
                  {timerOn ? '計時器' : ''}會依順位輪流。可以先用爬梯子抽出誰先，其他人再選自己的順位；也可以不抽，大家直接選。
                </p>
                <div className="gfb-btns">
                  <button type="button" className="gfb-btn" disabled={busy || total < 2} onClick={() => void begin(null)}>
                    不抽，大家選順位
                  </button>
                  <button type="button" className="gfb-btn main" disabled={busy || total < 2} onClick={() => setLadder(true)}>
                    爬梯子抽起始玩家
                  </button>
                </div>
                {total < 2 && <p className="gfb-hint rc-warn">至少要 2 位綁了帳號的玩家。</p>}
              </>
            ) : (
              <>
                <div className="gt-root gs-ladder">
                  <LadderTool key={bound.length} names={bound.map((p) => p.name)} onResult={setFirst} />
                </div>
                <div className="gfb-btns">
                  <button type="button" className="gfb-btn" onClick={() => setLadder(false)}>
                    返回
                  </button>
                  <button
                    type="button"
                    className="gfb-btn main"
                    disabled={busy || first === null}
                    onClick={() => first !== null && void begin(bound[first]?.id ?? null)}
                  >
                    {first !== null ? `${bound[first]?.name ?? ''} 先，開始選順位` : '先抽出結果'}
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {!showStart && !!info?.open && (
          <>
            {finished ? (
              <p className="gfb-hint">順位已確定。</p>
            ) : (
              <p className="gfb-hint">
                {targetIsStart
                  ? '起始玩家的順位固定是 1。'
                  : startId
                    ? '起始玩家是 1 號，其他人選自己的順位。選好前都能再改。'
                    : '每個人選一個自己的順位數字，不能重複。選好前都能再改。'}
                {isAdmin ? ' 點一位玩家，可以替他選。' : ''}
              </p>
            )}
            <ul className="gs-list">
              {sorted.map((p) => (
                <li key={p.id} className={`${target === p.id && !finished ? 'on' : ''}${p.id === startId ? ' start' : ''}`}>
                  <button
                    type="button"
                    className="gs-row"
                    disabled={!isAdmin || finished}
                    onClick={() => setTarget(p.id)}
                  >
                    <span className="gs-name">
                      {p.name}
                      {p.userId === myId ? '（你）' : ''}
                    </span>
                    <span className="gs-no">{picks[p.id] ?? '—'}</span>
                  </button>
                </li>
              ))}
            </ul>
            {unbound > 0 && <p className="gfb-hint">有 {unbound} 位玩家沒綁帳號，不參與順位。</p>}

            {!finished && target && !targetIsStart && (
              <div className="gs-grid" role="group" aria-label="選順位">
                {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                  const off = busy || takenBy(n) || (!!startId && n === 1)
                  return (
                    <button
                      key={n}
                      type="button"
                      className={picks[target] === n ? 'on' : ''}
                      disabled={off && picks[target] !== n}
                      onClick={() => void pick(n)}
                    >
                      {n}
                    </button>
                  )
                })}
              </div>
            )}
            {!finished && !target && !isAdmin && <p className="gfb-hint rc-warn">你不在這桌的玩家名單裡。</p>}

            {note && <p className="gfb-hint rc-warn">{note}</p>}

            {isAdmin && (
              <div className="gfb-btns">
                <button type="button" className="gfb-btn" disabled={busy} onClick={askRestart}>
                  {armed ? '再按一次，清掉重來' : '重抽／重選'}
                </button>
                {!finished && (
                  <button type="button" className="gfb-btn main" disabled={!allPicked || busy} onClick={() => void confirm()}>
                    確定
                  </button>
                )}
              </div>
            )}
            {isAdmin && !finished && !allPicked && <p className="gfb-hint">每位玩家都選好才能按確定。</p>}
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
